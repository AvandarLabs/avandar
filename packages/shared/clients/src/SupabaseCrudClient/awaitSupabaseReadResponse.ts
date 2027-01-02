import { PostgrestError } from "@supabase/postgrest-js";

// Every runtime this package supports has this global. Declared here because
// the package is built without browser or Node types.
declare const DOMException: new (message?: string, name?: string) => Error;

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

type RawPostgrestResponse<Data> = Readonly<{
  data?: Data | null;
  error?: unknown;
  status?: unknown;
}>;

type SupabaseReadQuery<Data> =
  | PromiseLike<RawPostgrestResponse<Data>>
  | Readonly<{
      throwOnError: () => PromiseLike<RawPostgrestResponse<Data>>;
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

function _reconstructFetchRejection(fields: PostgrestErrorFields): Error {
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
    return Object.assign(new Error("Network error"), { code: "ERR_NETWORK" });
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
  return new Error(message.length > 0 ? message : "PostgREST transport error");
}

function _getReadQueryPromise<Data>(
  readQuery: SupabaseReadQuery<Data>,
): PromiseLike<RawPostgrestResponse<Data>> {
  const candidate = readQuery as {
    then?: unknown;
    throwOnError?: () => PromiseLike<RawPostgrestResponse<Data>>;
  };
  if (typeof candidate.then === "function") {
    return readQuery as PromiseLike<RawPostgrestResponse<Data>>;
  }
  // Non-thenable test doubles require throwOnError().
  if (typeof candidate.throwOnError === "function") {
    return candidate.throwOnError();
  }
  return readQuery as PromiseLike<RawPostgrestResponse<Data>>;
}

/**
 * Returns the data a PostgREST read answered with, for example a page of rows
 * or one row by ID. HTTP errors retain numeric status, and transport failures
 * are reconstructed so downstream classifiers can distinguish them.
 */
export async function awaitSupabaseReadResponse<Data>(
  readQuery: SupabaseReadQuery<Data>,
): Promise<Data> {
  const response = await _getReadQueryPromise(readQuery);
  if (typeof response !== "object" || response === null) {
    return response as Data;
  }
  const hasError = response.error !== null && response.error !== undefined;
  const hasAuthDeniedStatus =
    response.status === 401 || response.status === 403;
  if (!hasError && !hasAuthDeniedStatus) {
    return response.data as Data;
  }
  const fields = _extractErrorFields(response.error);
  if (response.status === 0) {
    throw _reconstructFetchRejection(fields);
  }
  const postgrestError = new PostgrestError(fields);
  if (typeof response.status === "number") {
    Object.assign(postgrestError, { status: response.status });
  }
  throw postgrestError;
}
