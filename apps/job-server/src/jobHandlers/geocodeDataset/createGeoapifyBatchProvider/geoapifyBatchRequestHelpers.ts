import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
import type {
  GeocodeBatchErrorClassification,
  GeocodeBatchProviderError,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";

const BODY_SIZE_EXCEEDED_ERROR = new Error("body_size_exceeded");
const CONTRADICTORY_ERROR_KEYS = [
  "error",
  "errors",
  "error_code",
  "errorCode",
  "error_message",
  "errorMessage",
  "message",
  "statusCode",
] as const;

/** First cancellation reason latched for an active request deadline. */
export type BatchRequestAbortCause = "timeout" | "aborted" | undefined;

/** Post-dispatch failure classification shared by submit and read calls. */
export type PostDispatchClassification = Extract<
  GeocodeBatchErrorClassification,
  "ambiguous" | "read_failed"
>;

/** Shared deadline handle bounding fetch and body reading for one request. */
export type BatchRequestDeadline = {
  signal: AbortSignal;
  getAbortCause: () => BatchRequestAbortCause;
  isExpiredOrAborted: () => boolean;
  cleanup: () => void;
};

/**
 * Predicate certifying whether a non-2xx HTTP status guarantees the provider
 * refused a batch submission without accepting or billing it.
 */
export type CertifiedRefusalPredicate = (
  options: Readonly<{ status: number }>,
) => boolean;

function _cancelReaderSafely(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): void {
  try {
    void reader.cancel().catch(() => {});
  } catch {
    // Ignore synchronous cancellation errors on abandoned streams.
  }
}

function _releaseReaderLockSafely(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): void {
  try {
    reader.releaseLock();
  } catch {
    // Ignore lock-release errors on faulty or non-standard stream readers.
  }
}

function _abortReaderSafely(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): void {
  _cancelReaderSafely(reader);
  _releaseReaderLockSafely(reader);
}

type PumpStreamOptions = {
  reader: ReadableStreamDefaultReader<Uint8Array>;
  deadline: BatchRequestDeadline;
  maxResponseBytes: number;
  onComplete: (text: string) => void;
  onOverflow: () => void;
  onFailure: () => void;
};

function _decodeNonFinalChunk(
  options: Readonly<{
    value: Uint8Array;
    decoder: TextDecoder;
    chunks: string[];
  }>,
): boolean {
  try {
    options.chunks.push(
      options.decoder.decode(options.value, { stream: true }),
    );
    return true;
  } catch {
    return false;
  }
}

function _joinDecodedChunks(
  options: Readonly<{ decoder: TextDecoder; chunks: string[] }>,
): string | undefined {
  try {
    options.chunks.push(options.decoder.decode());
    return options.chunks.join("");
  } catch {
    return undefined;
  }
}

function _pumpStreamChunks(options: Readonly<PumpStreamOptions>): void {
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let totalBytes = 0;
  const onChunk = (chunk: ReadableStreamReadResult<Uint8Array>) => {
    if (options.deadline.isExpiredOrAborted()) {
      options.onFailure();
      return;
    }
    if (chunk.done) {
      const text = _joinDecodedChunks({ decoder, chunks });
      if (text === undefined) {
        options.onFailure();
        return;
      }
      options.onComplete(text);
      return;
    }
    if (!(chunk.value instanceof Uint8Array)) {
      options.onFailure();
      return;
    }
    totalBytes += chunk.value.byteLength;
    if (totalBytes > options.maxResponseBytes) {
      options.onOverflow();
      return;
    }
    if (!_decodeNonFinalChunk({ value: chunk.value, decoder, chunks })) {
      options.onFailure();
      return;
    }
    readChunk();
  };
  const readChunk = () => {
    try {
      void options.reader.read().then(onChunk, options.onFailure);
    } catch {
      options.onFailure();
    }
  };
  readChunk();
}

function _settleStreamRead(
  options: Readonly<{
    reader: ReadableStreamDefaultReader<Uint8Array>;
    outcome: string | Error;
    resolve: (text: string) => void;
    reject: (error: Error) => void;
  }>,
): void {
  if (typeof options.outcome === "string") {
    _releaseReaderLockSafely(options.reader);
    options.resolve(options.outcome);
    return;
  }
  _abortReaderSafely(options.reader);
  options.reject(options.outcome);
}

function _readStreamText(
  options: Readonly<{
    body: ReadableStream<Uint8Array>;
    deadline: BatchRequestDeadline;
    maxResponseBytes: number;
  }>,
): Promise<string> {
  const reader = options.body.getReader();
  if (options.deadline.isExpiredOrAborted()) {
    _abortReaderSafely(reader);
    return Promise.reject(new Error("aborted"));
  }
  return new Promise<string>((resolve, reject) => {
    let isSettled = false;
    const finish = (outcome: string | Error) => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      options.deadline.signal.removeEventListener("abort", onFailure);
      _settleStreamRead({ reader, outcome, resolve, reject });
    };
    const onFailure = () => {
      finish(new Error("stream_failed"));
    };
    options.deadline.signal.addEventListener("abort", onFailure, {
      once: true,
    });
    _pumpStreamChunks({
      reader,
      deadline: options.deadline,
      maxResponseBytes: options.maxResponseBytes,
      onComplete: finish,
      onOverflow: () => {
        finish(BODY_SIZE_EXCEEDED_ERROR);
      },
      onFailure,
    });
  });
}

function _selectReadableStreamBody(
  response: Response,
): ReadableStream<Uint8Array> | undefined {
  const body = response.body;
  if (body === null || body === undefined) {
    return undefined;
  }
  return typeof body.getReader === "function" ? body : undefined;
}

function _startResponseTextRead(
  options: Readonly<{
    response: Response;
    deadline: BatchRequestDeadline;
    maxResponseBytes: number;
  }>,
): { promise: Promise<string>; usesStreamReader: boolean } {
  const streamBody = _selectReadableStreamBody(options.response);
  if (streamBody !== undefined) {
    return {
      promise: _readStreamText({
        body: streamBody,
        deadline: options.deadline,
        maxResponseBytes: options.maxResponseBytes,
      }),
      usesStreamReader: true,
    };
  }
  return {
    promise: Promise.resolve()
      .then(() => {
        return options.response.text();
      })
      .then((text) => {
        if (Buffer.byteLength(text, "utf8") > options.maxResponseBytes) {
          throw BODY_SIZE_EXCEEDED_ERROR;
        }
        return text;
      }),
    usesStreamReader: false,
  };
}

/**
 * Checks whether a Geoapify JSON object carries contradictory error metadata
 * or an explicit `ok: false` / `success: false` flag.
 *
 * Used by `createGeoapifyBatchProvider` and `parseGeoapifyBatchReadBody` to
 * fail closed on error-bearing HTTP 200 or 202 payloads.
 */
export function hasContradictoryGeoapifyErrorFields(
  record: Readonly<Record<string, unknown>>,
): boolean {
  const hasErrorKey = CONTRADICTORY_ERROR_KEYS.some((key) => {
    return Object.hasOwn(record, key) && record[key] !== undefined;
  });
  if (hasErrorKey) {
    return true;
  }
  return (
    (Object.hasOwn(record, "ok") && record.ok === false) ||
    (Object.hasOwn(record, "success") && record.success === false)
  );
}

/**
 * Cancels an unread or abandoned response body without throwing.
 *
 * Called by `executeGeoapifyBatchRequest` and `readGeoapifyResponseText`.
 */
export function cancelGeoapifyResponseBody(response: Response): void {
  try {
    const cancellation = response.body?.cancel?.();
    if (cancellation !== undefined) {
      void Promise.resolve(cancellation).catch(() => {});
    }
  } catch {
    // Ignore synchronous cancellation errors on abandoned responses.
  }
}

/**
 * Maps a latched timeout or caller abort cause to a sanitized provider error,
 * falling back to `geoapify_network_error` when neither fired.
 *
 * Called by `executeGeoapifyBatchRequest` and `readGeoapifyResponseText`.
 */
export function makeGeoapifyFailureFromAbortCause(
  options: Readonly<{
    abortCause: BatchRequestAbortCause;
    classification: PostDispatchClassification;
  }>,
): GeocodeBatchProviderError {
  if (options.abortCause === "timeout") {
    return createGeocodeBatchProviderError({
      code: "geoapify_timeout",
      classification: options.classification,
    });
  }
  if (options.abortCause === "aborted") {
    return createGeocodeBatchProviderError({
      code: "geoapify_aborted",
      classification: options.classification,
    });
  }
  return createGeocodeBatchProviderError({
    code: "geoapify_network_error",
    classification: options.classification,
  });
}

function _buildResponseReadFailure(
  options: Readonly<{
    error: unknown;
    deadline: BatchRequestDeadline;
    classification: PostDispatchClassification;
  }>,
): GeocodeBatchProviderError {
  if (options.error === BODY_SIZE_EXCEEDED_ERROR) {
    return createGeocodeBatchProviderError({
      code: "geoapify_invalid_response",
      classification: options.classification,
    });
  }
  return makeGeoapifyFailureFromAbortCause({
    abortCause: options.deadline.getAbortCause(),
    classification: options.classification,
  });
}

/**
 * Reads a response body as bounded UTF-8 text under the shared request
 * deadline, cancelling unread bytes on abort or byte-cap overflow.
 *
 * Called exclusively by `executeGeoapifyBatchRequest`.
 */
export async function readGeoapifyResponseText(
  options: Readonly<{
    response: Response;
    deadline: BatchRequestDeadline;
    classification: PostDispatchClassification;
    maxResponseBytes: number;
  }>,
): Promise<string> {
  const { response, deadline, classification, maxResponseBytes } = options;
  let usesStreamReader = false;
  let raced: { aborted: true } | { aborted: false; value: string };
  try {
    const started = _startResponseTextRead({
      response,
      deadline,
      maxResponseBytes,
    });
    usesStreamReader = started.usesStreamReader;
    raced = await AbortRaceHelpers.awaitOrAbort({
      promise: started.promise,
      signal: deadline.signal,
    });
  } catch (error) {
    if (!usesStreamReader) {
      cancelGeoapifyResponseBody(response);
    }
    throw _buildResponseReadFailure({ error, deadline, classification });
  }
  if (raced.aborted || deadline.isExpiredOrAborted()) {
    if (!usesStreamReader) {
      cancelGeoapifyResponseBody(response);
    }
    throw makeGeoapifyFailureFromAbortCause({
      abortCause: deadline.getAbortCause() ?? "aborted",
      classification,
    });
  }
  return raced.value;
}
