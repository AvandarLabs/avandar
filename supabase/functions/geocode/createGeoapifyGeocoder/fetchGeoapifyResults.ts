import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import {
  BAD_GATEWAY,
  GATEWAY_TIMEOUT,
  TOO_MANY_REQUESTS,
} from "@sbfn/_shared/httpCodes.ts";

const REQUEST_TIMEOUT_MS = 12000;

type _FetchOptions = {
  url: URL;
  fetchFn: typeof fetch;
  signal?: AbortSignal;
  onAttempt: () => void;
};

function _createTimeoutError(): AvaHTTPError {
  return new AvaHTTPError(
    "The address search provider timed out.",
    GATEWAY_TIMEOUT,
  );
}

/** The caller cancelled an in-progress geocoding search. */
export class GeoapifyCancellationError extends AvaHTTPError {
  constructor() {
    super("Address search was cancelled.", BAD_GATEWAY);
  }
}

function _parseHttpDate(value: string): Date {
  const obsoleteDate =
    /^(\w+, \d{2}-\w{3}-)(\d{2})( \d{2}:\d{2}:\d{2} GMT)$/.exec(value);
  if (obsoleteDate) {
    const [, prefix, yearSuffix, suffix] = obsoleteDate;
    // RFC 850's two-digit HTTP year can represent dates up to 50 years ahead.
    const cutoff = new Date();
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() + 50);
    const year =
      Math.floor(cutoff.getUTCFullYear() / 100) * 100 + Number(yearSuffix);
    const date = new Date(`${prefix}${year}${suffix}`);
    return date > cutoff ? new Date(`${prefix}${year - 100}${suffix}`) : date;
  }
  return new Date(value.includes(",") ? value : `${value} GMT`);
}

function _parseRetryAfterSeconds(
  value: string | undefined,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }

  // Date parsing is permissive. Compare with HTTP-date formats so other
  // date-like strings and invalid calendar dates cannot become retry delays.
  const date = _parseHttpDate(value);
  const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) {
    return undefined;
  }
  const httpDate = date.toUTCString();
  const [weekday, day, month, year, time] = httpDate.split(" ");
  if (year === undefined || !/^\d{4}$/.test(year)) {
    return undefined;
  }
  const fullWeekday = date.toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });
  const rfc850Date = `${fullWeekday}, ${day}-${month}-${year.slice(-2)} ${time} GMT`;
  const asctimeDate = `${weekday!.slice(0, 3)} ${month} ${day!.replace(/^0/, " ")} ${time} ${year}`;
  if (![httpDate, rfc850Date, asctimeDate].includes(value)) {
    return undefined;
  }
  return Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
}

function _createResponseError(response: Response): AvaHTTPError {
  if (response.status === GATEWAY_TIMEOUT) {
    return _createTimeoutError();
  }
  if (response.status === TOO_MANY_REQUESTS) {
    return new AvaHTTPError(
      "The address search provider is rate limited.",
      TOO_MANY_REQUESTS,
      _parseRetryAfterSeconds(response.headers.get("Retry-After") ?? undefined),
    );
  }
  return new AvaHTTPError(
    "The address search provider sent an unexpected response.",
    BAD_GATEWAY,
  );
}

async function _readBodyJson({
  body,
  signal,
}: {
  body: ReadableStream<Uint8Array>;
  signal: AbortSignal;
}): Promise<unknown> {
  // Own the reader so abort can stop a body read even when the transport
  // ignores the fetch signal. UTF-8 decoding retains split characters.
  const reader = body.getReader();
  const cancelBody = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancelBody, { once: true });
  try {
    const decoder = new TextDecoder();
    let jsonText = "";
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) {
        return JSON.parse(`${jsonText}${decoder.decode()}`);
      }
      jsonText = `${jsonText}${decoder.decode(value, { stream: true })}`;
    }
  } finally {
    signal.removeEventListener("abort", cancelBody);
    // Cancel any unread bytes on failure. A completed stream is already
    // closed. Release the lock without waiting on underlying cancellation.
    cancelBody();
    reader.releaseLock();
  }
}

async function _readResponse({
  url,
  fetchFn,
  signal,
  onAttempt,
}: _FetchOptions & { signal: AbortSignal }): Promise<unknown> {
  let response: Response;
  try {
    onAttempt();
  } catch {
    // Diagnostics must never interrupt the provider fetch.
  }
  try {
    response = await fetchFn(url, { signal });
  } catch {
    throw new AvaHTTPError(
      "The address search provider could not be reached.",
      BAD_GATEWAY,
    );
  }
  if (signal.aborted || !response.ok) {
    // Failed or late responses need no further body consumption. Cancellation
    // must not extend the attempt deadline or expose stream failure details.
    void response.body?.cancel().catch(() => {});
    throw signal.aborted
      ? new GeoapifyCancellationError()
      : _createResponseError(response);
  }
  try {
    return response.body
      ? await _readBodyJson({ body: response.body, signal })
      : await response.json();
  } catch {
    throw new AvaHTTPError(
      "The address search provider sent an unexpected response.",
      BAD_GATEWAY,
    );
  }
}

async function _fetchAttempt(
  options: _FetchOptions & { searchDeadline: number },
): Promise<unknown> {
  const { signal, searchDeadline } = options;
  const attemptDeadline = Math.min(
    searchDeadline,
    performance.now() + REQUEST_TIMEOUT_MS,
  );
  const controller = new AbortController();
  const assertActive = () => {
    if (signal?.aborted || performance.now() >= attemptDeadline) {
      controller.abort();
      throw signal?.aborted
        ? new GeoapifyCancellationError()
        : _createTimeoutError();
    }
  };
  assertActive();
  const aborted = Promise.withResolvers<never>();
  const abortAttempt = () => {
    aborted.reject(
      signal?.aborted ? new GeoapifyCancellationError() : _createTimeoutError(),
    );
    controller.abort();
  };
  const timer = setTimeout(
    abortAttempt,
    Math.max(0, Math.ceil(attemptDeadline - performance.now())),
  );
  signal?.addEventListener("abort", abortAttempt, { once: true });
  try {
    // Bound waiting for headers and JSON, even if transport cancellation is
    // slow. Any response arriving after the abort is discarded and cancelled.
    assertActive();
    const body = await Promise.race([
      aborted.promise,
      _readResponse({ ...options, signal: controller.signal }),
    ]);
    // The event loop can delay timers. Reject late successful responses,
    // while preserving terminal provider failures already observed.
    assertActive();
    return body;
  } catch (error) {
    throw signal?.aborted ? new GeoapifyCancellationError() : error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abortAttempt);
  }
}

/**
 * Fetches the Geoapify JSON payload for createGeoapifyGeocoder. Each attempt
 * has a 12-second deadline, with one replay reserved for timeouts.
 */
export async function fetchGeoapifyResults(
  options: _FetchOptions,
): Promise<unknown> {
  const attemptOptions = {
    ...options,
    searchDeadline: performance.now() + 2 * REQUEST_TIMEOUT_MS,
  };
  try {
    return await _fetchAttempt(attemptOptions);
  } catch (error) {
    if (error instanceof AvaHTTPError && error.httpCode === GATEWAY_TIMEOUT) {
      return await _fetchAttempt(attemptOptions);
    }
    throw error;
  }
}
