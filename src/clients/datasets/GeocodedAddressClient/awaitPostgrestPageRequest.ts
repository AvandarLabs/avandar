import { HttpClientError } from "$/utils/HttpClientFactory/HttpClientError";

const FETCH_NETWORK_TYPE_ERROR_PATTERN =
  /^(failed to fetch|fetch failed|load failed|networkerror when attempting to fetch resource\.?|network request failed)(?:$|[:\s.(])/i;

const HTTP_CLIENT_NETWORK_ERROR_PATTERN =
  /^HttpClientError: HTTP [A-Z]+ request failed before a response arrived\.$/;

const CAUSED_BY_CODE_PATTERN = /\n\nCaused by: [^\n]* \(([A-Z0-9_]+)\)(?:\n|$)/;

const CAUSED_BY_ABORT_PATTERN =
  /\n\nCaused by: (?:AbortError(?::|$)|[^\n]* \(ABORT_ERR\)(?:\n|$))/;

const TRANSIENT_CAUSE_CODES: ReadonlySet<string> = new Set([
  "EAI_AGAIN",
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ENETRESET",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "ERR_NETWORK",
  "ERR_TIMEOUT",
  "ETIMEDOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_SOCKET",
]);

type PostgrestPageQuery<Response> =
  | PromiseLike<Response>
  | Readonly<{
      throwOnError: () => PromiseLike<Response>;
    }>;

type PostgrestErrorFields = Readonly<{
  message: string;
  details: string;
  hint: string;
  code: string;
}>;

function _extractErrorFields(error: unknown): PostgrestErrorFields {
  if (typeof error !== "object" || error === null) {
    return { message: "", details: "", hint: "", code: "" };
  }
  const record = error as Record<string, unknown>;
  return {
    message: typeof record.message === "string" ? record.message : "",
    details: typeof record.details === "string" ? record.details : "",
    hint: typeof record.hint === "string" ? record.hint : "",
    code: typeof record.code === "string" ? record.code : "",
  };
}

function _reconstructPostgrestFetchRejection(
  fields: PostgrestErrorFields,
): Error {
  const { message, details, hint } = fields;
  if (
    /^AbortError(?::|$)/.test(message) ||
    hint.startsWith("Request was aborted") ||
    CAUSED_BY_ABORT_PATTERN.test(details)
  ) {
    return new DOMException("Aborted", "AbortError");
  }
  if (/^TimeoutError(?::|$)/.test(message)) {
    return new DOMException("Request timed out", "TimeoutError");
  }
  if (HTTP_CLIENT_NETWORK_ERROR_PATTERN.test(message)) {
    return new HttpClientError({ kind: "network", method: "GET" });
  }
  const causeMatch = CAUSED_BY_CODE_PATTERN.exec(details);
  const causeCode = causeMatch?.[1];
  if (causeCode !== undefined && TRANSIENT_CAUSE_CODES.has(causeCode)) {
    const cause = Object.assign(new Error("Transport error"), {
      code: causeCode,
    });
    return new TypeError("fetch failed", { cause });
  }
  if (message.startsWith("TypeError: ")) {
    const suffix = message.slice("TypeError: ".length).trim();
    const fetchMatch = FETCH_NETWORK_TYPE_ERROR_PATTERN.exec(suffix);
    const matchedMessage = fetchMatch?.[1];
    if (matchedMessage !== undefined) {
      return new TypeError(matchedMessage);
    }
  }
  return new Error("PostgREST transport error");
}

function _getPageQueryPromise<Response>(
  request: PostgrestPageQuery<Response>,
): PromiseLike<Response> {
  const candidate = request as {
    then?: unknown;
    throwOnError?: () => PromiseLike<Response>;
  };
  if (typeof candidate.then === "function") {
    return request as PromiseLike<Response>;
  }
  if (typeof candidate.throwOnError === "function") {
    return candidate.throwOnError();
  }
  return request as PromiseLike<Response>;
}

/**
 * Internal helper for `readAllFoundLocations` that awaits a PostgREST query
 * without `.throwOnError()`. Reconstructs `status: 0` `fetch` rejections so
 * transient transport classification stays intact, and throws an error
 * carrying only allowlisted `response.error` string fields (`message`,
 * `details`, `hint`, `code`) plus numeric `response.status` on server errors.
 * Falls back to `.throwOnError()` only for non-thenable test doubles. Callers
 * must wrap this promise in `awaitSanitizedFoundLocationWebCall` before
 * exposing any rejection.
 */
export async function awaitPostgrestPageRequest<
  Response extends Readonly<{
    data?: unknown;
    error?: unknown;
    status?: unknown;
  }>,
>(request: PostgrestPageQuery<Response>): Promise<Response> {
  const response = await _getPageQueryPromise(request);
  if (typeof response !== "object" || response === null) {
    return response;
  }
  const hasError = response.error !== null && response.error !== undefined;
  const hasAuthDeniedStatus =
    response.status === 401 || response.status === 403;
  if (!hasError && !hasAuthDeniedStatus) {
    return response;
  }
  const fields = _extractErrorFields(response.error);
  if (response.status === 0) {
    throw _reconstructPostgrestFetchRejection(fields);
  }
  const statusField =
    typeof response.status === "number" ? { status: response.status } : {};
  throw Object.assign(
    new Error(fields.message.length > 0 ? fields.message : "PostgREST error"),
    {
      details: fields.details,
      hint: fields.hint,
      code: fields.code,
    },
    statusField,
  );
}
