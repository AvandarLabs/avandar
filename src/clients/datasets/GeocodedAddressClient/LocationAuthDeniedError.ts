const MAX_CAUSE_DEPTH = 4;

/** HTTP status codes indicating a location catalog auth or access denial. */
export type LocationAuthDeniedStatus = 401 | 403;

/** The refusal each PostgREST or Postgres access code stands for. */
const REFUSED_STATUS_BY_CODE = new Map<string, LocationAuthDeniedStatus>([
  ["42501", 403],
  ["PGRST301", 401],
  ["PGRST302", 401],
  ["PGRST303", 401],
]);

const REFUSED_READ_CODES: ReadonlySet<string> = new Set(
  REFUSED_STATUS_BY_CODE.keys(),
);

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
  const hasDefinitiveHttpStatus =
    typeof candidate.status === "number" &&
    Number.isFinite(candidate.status) &&
    candidate.status > 0;
  if (
    !hasDefinitiveHttpStatus &&
    (candidate.statusCode === 401 || candidate.statusCode === 403)
  ) {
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
 * Returns 401 or 403 when `error` is a server refusal, read from its HTTP
 * status or, for reads that report only a code, from the code.
 */
export function getRefusedReadStatusFromError(
  error: unknown,
): LocationAuthDeniedStatus | undefined {
  const status = getHttpAuthDeniedStatusFromError(error);
  if (status !== undefined) {
    return status;
  }
  const code = getVettedErrorCodeFromError({
    error,
    safeCodes: REFUSED_READ_CODES,
  });
  return code === undefined ? undefined : REFUSED_STATUS_BY_CODE.get(code);
}
