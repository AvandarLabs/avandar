const MAX_CAUSE_DEPTH = 4;

/** HTTP status codes indicating a location catalog auth or access denial. */
export type LocationAuthDeniedStatus = 401 | 403;

/**
 * Sanitized error thrown when a location catalog or found-locations web read
 * fails with HTTP 401 or 403. Carries only a fixed PII-free message, numeric
 * HTTP status, and optional vetted machine-readable code, never raw causes,
 * details, hints, or response payloads.
 */
export class LocationAuthDeniedError extends Error {
  readonly status: LocationAuthDeniedStatus;
  declare readonly code?: string;

  constructor(
    options: Readonly<{
      message: string;
      status: LocationAuthDeniedStatus;
      code?: string;
    }>,
  ) {
    super(options.message);
    this.name = "LocationAuthDeniedError";
    this.status = options.status;
    if (options.code !== undefined) {
      Object.defineProperty(this, "code", {
        value: options.code,
        enumerable: true,
        configurable: true,
      });
    }
  }
}

type ErrorLikeRecord = {
  code?: unknown;
  status?: unknown;
  statusCode?: unknown;
  cause?: unknown;
};

function _asErrorLikeRecord(error: unknown): ErrorLikeRecord | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  return error as ErrorLikeRecord;
}

function _walkHttpAuthDeniedStatus(
  options: Readonly<{
    error: unknown;
    depth: number;
    visited: Set<unknown>;
  }>,
): LocationAuthDeniedStatus | undefined {
  const { error, depth, visited } = options;
  if (depth > MAX_CAUSE_DEPTH || visited.has(error)) {
    return undefined;
  }
  const candidate = _asErrorLikeRecord(error);
  if (candidate === undefined) {
    return undefined;
  }
  visited.add(error);
  if (candidate.status === 401 || candidate.status === 403) {
    return candidate.status;
  }
  if (candidate.statusCode === 401 || candidate.statusCode === 403) {
    return candidate.statusCode;
  }
  if (candidate.cause === undefined) {
    return undefined;
  }
  return _walkHttpAuthDeniedStatus({
    error: candidate.cause,
    depth: depth + 1,
    visited,
  });
}

function _walkVettedErrorCode(
  options: Readonly<{
    error: unknown;
    safeCodes: ReadonlySet<string>;
    depth: number;
    visited: Set<unknown>;
  }>,
): string | undefined {
  const { error, safeCodes, depth, visited } = options;
  if (depth > MAX_CAUSE_DEPTH || visited.has(error)) {
    return undefined;
  }
  const candidate = _asErrorLikeRecord(error);
  if (candidate === undefined) {
    return undefined;
  }
  visited.add(error);
  if (typeof candidate.code === "string" && safeCodes.has(candidate.code)) {
    return candidate.code;
  }
  if (candidate.cause === undefined) {
    return undefined;
  }
  return _walkVettedErrorCode({
    error: candidate.cause,
    safeCodes,
    depth: depth + 1,
    visited,
  });
}

/** Checks whether `error` is a sanitized `LocationAuthDeniedError`. */
export function isLocationAuthDeniedError(
  error: unknown,
): error is LocationAuthDeniedError {
  return error instanceof LocationAuthDeniedError;
}

/**
 * Extracts a numeric HTTP 401 or 403 status from `error`, inspecting
 * `.status`, `.statusCode`, and nested `.cause` links up to depth 4 with
 * cycle protection.
 */
export function getHttpAuthDeniedStatusFromError(
  error: unknown,
): LocationAuthDeniedStatus | undefined {
  return _walkHttpAuthDeniedStatus({
    error,
    depth: 0,
    visited: new Set(),
  });
}

/**
 * Extracts the first allowlisted machine-readable error code from `error` or
 * its `.cause` chain up to depth 4 with cycle protection.
 */
export function getVettedErrorCodeFromError(
  options: Readonly<{ error: unknown; safeCodes: ReadonlySet<string> }>,
): string | undefined {
  return _walkVettedErrorCode({
    error: options.error,
    safeCodes: options.safeCodes,
    depth: 0,
    visited: new Set(),
  });
}

/**
 * Awaits a PostgREST query without `.throwOnError()` and throws an error with
 * both `response.error` fields and numeric HTTP `response.status` when
 * PostgREST reports an error or HTTP 401/403 status, while preserving plain
 * `{ data }` mock responses and direct rejections.
 */
export async function awaitPostgrestPageRequest<
  Response extends Readonly<{
    data?: unknown;
    error?: unknown;
    status?: unknown;
  }>,
>(request: PromiseLike<Response>): Promise<Response> {
  const response = await request;
  if (typeof response !== "object" || response === null) {
    return response;
  }
  const hasError = response.error !== null && response.error !== undefined;
  const hasAuthDeniedStatus =
    response.status === 401 || response.status === 403;
  if (hasError || hasAuthDeniedStatus) {
    const errorFields =
      hasError && typeof response.error === "object" ? response.error : {};
    const statusField =
      typeof response.status === "number" ? { status: response.status } : {};
    throw Object.assign(new Error("PostgREST error"), errorFields, statusField);
  }
  return response;
}
