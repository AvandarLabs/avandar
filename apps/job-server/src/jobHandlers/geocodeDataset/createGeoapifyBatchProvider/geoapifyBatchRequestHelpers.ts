import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
import type {
  GeocodeBatchErrorClassification,
  GeocodeBatchProviderError,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";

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

function _decodeStreamChunk(
  options: Readonly<{
    chunk: ReadableStreamReadResult<Uint8Array>;
    decoder: TextDecoder;
    chunks: string[];
  }>,
): { ok: true; done: boolean } | { ok: false } {
  try {
    if (options.chunk.done) {
      options.chunks.push(options.decoder.decode());
      return { ok: true, done: true };
    }
    options.chunks.push(
      options.decoder.decode(options.chunk.value, { stream: true }),
    );
    return { ok: true, done: false };
  } catch {
    return { ok: false };
  }
}

function _pumpStreamChunks(
  options: Readonly<{
    reader: ReadableStreamDefaultReader<Uint8Array>;
    deadline: BatchRequestDeadline;
    onComplete: (text: string) => void;
    onFailure: () => void;
  }>,
): void {
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  const readChunk = () => {
    let readPromise: Promise<ReadableStreamReadResult<Uint8Array>>;
    try {
      readPromise = options.reader.read();
    } catch {
      options.onFailure();
      return;
    }
    void readPromise.then(
      (chunk) => {
        if (options.deadline.isExpiredOrAborted()) {
          options.onFailure();
          return;
        }
        const decoded = _decodeStreamChunk({ chunk, decoder, chunks });
        if (!decoded.ok) {
          options.onFailure();
          return;
        }
        if (decoded.done) {
          options.onComplete(chunks.join(""));
          return;
        }
        readChunk();
      },
      () => {
        options.onFailure();
      },
    );
  };
  readChunk();
}

function _readStreamText(
  options: Readonly<{
    body: ReadableStream<Uint8Array>;
    deadline: BatchRequestDeadline;
  }>,
): Promise<string> {
  const reader = options.body.getReader();
  if (options.deadline.isExpiredOrAborted()) {
    _cancelReaderSafely(reader);
    _releaseReaderLockSafely(reader);
    return Promise.reject(new Error("aborted"));
  }
  return new Promise<string>((resolve, reject) => {
    let isSettled = false;
    const finish = (text: string | undefined) => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      options.deadline.signal.removeEventListener("abort", onAbort);
      if (text === undefined) {
        _cancelReaderSafely(reader);
        _releaseReaderLockSafely(reader);
        reject(new Error("stream_failed"));
        return;
      }
      _releaseReaderLockSafely(reader);
      resolve(text);
    };
    const onAbort = () => {
      finish(undefined);
    };
    options.deadline.signal.addEventListener("abort", onAbort, { once: true });
    _pumpStreamChunks({
      reader,
      deadline: options.deadline,
      onComplete: finish,
      onFailure: onAbort,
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
  options: Readonly<{ response: Response; deadline: BatchRequestDeadline }>,
): { promise: Promise<string>; usesStreamReader: boolean } {
  const streamBody = _selectReadableStreamBody(options.response);
  if (streamBody !== undefined) {
    return {
      promise: _readStreamText({
        body: streamBody,
        deadline: options.deadline,
      }),
      usesStreamReader: true,
    };
  }
  return {
    promise: Promise.resolve().then(() => {
      return options.response.text();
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

/**
 * Reads a response body as UTF-8 text under the shared request deadline,
 * racing non-cooperative streams and cancelling unread bytes on abort.
 *
 * Called exclusively by `executeGeoapifyBatchRequest`.
 */
export async function readGeoapifyResponseText(
  options: Readonly<{
    response: Response;
    deadline: BatchRequestDeadline;
    classification: PostDispatchClassification;
  }>,
): Promise<string> {
  const { response, deadline, classification } = options;
  let usesStreamReader = false;
  let raced: { aborted: true } | { aborted: false; value: string };
  try {
    const started = _startResponseTextRead({ response, deadline });
    usesStreamReader = started.usesStreamReader;
    raced = await AbortRaceHelpers.awaitOrAbort({
      promise: started.promise,
      signal: deadline.signal,
    });
  } catch {
    if (!usesStreamReader) {
      cancelGeoapifyResponseBody(response);
    }
    throw makeGeoapifyFailureFromAbortCause({
      abortCause: deadline.getAbortCause(),
      classification,
    });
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
