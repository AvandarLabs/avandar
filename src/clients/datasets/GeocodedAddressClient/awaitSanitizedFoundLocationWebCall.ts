import { HttpClientError } from "$/utils/HttpClientFactory/HttpClientError";
import {
  getHttpAuthDeniedStatusFromError,
  getVettedErrorCodeFromError,
  LocationAuthDeniedError,
} from "./LocationAuthDeniedError";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";

export {
  awaitPostgrestPageRequest,
  getHttpAuthDeniedStatusFromError,
  getVettedErrorCodeFromError,
  isLocationAuthDeniedError,
  LocationAuthDeniedError,
} from "./LocationAuthDeniedError";
export type { LocationAuthDeniedStatus } from "./LocationAuthDeniedError";

const MAX_CAUSE_DEPTH = 4;

// Only known SQLSTATEs and RPC hints may cross the client error boundary.
const SAFE_WEB_ERROR_CODES: ReadonlySet<string> = new Set([
  "22003",
  "22023",
  "22P02",
  "23502",
  "23503",
  "23505",
  "23514",
  "42501",
  "P0002",
  "PGRST301",
  "PGRST302",
  "PGRST303",
]);

const SAFE_RPC_HINTS: ReadonlySet<string> = new Set([
  "dataset_editor_required",
  "location_invalid",
  "no_binding",
] satisfies GeocodedAddress.ManualLocationErrorHint[]);

const EXPLICIT_TIMEOUT_ERROR_CODES: ReadonlySet<string> = new Set([
  "ERR_TIMEOUT",
  "ETIMEDOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
]);

const EXPLICIT_NETWORK_ERROR_CODES: ReadonlySet<string> = new Set([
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
  "UND_ERR_SOCKET",
]);

const FETCH_NETWORK_TYPE_ERROR_PATTERN =
  /^(?:failed to fetch|fetch failed|load failed|networkerror when attempting to fetch resource\.?|network request failed)(?:$|[:\s.(])/i;

/**
 * Non-PII reason why an initial found-location web request was classified as a
 * transient transport loss. Consumed by location catalog readers to decide
 * whether a verified offline snapshot may be reused.
 */
export type FoundLocationTransientTransportReason =
  | "offline"
  | "network"
  | "timeout";

/**
 * Sanitized error thrown when an initial found-location web request fails due
 * to a positively identified transient transport loss. Carries only a fixed
 * message and non-PII reason, never raw causes or response payloads.
 */
export class FoundLocationTransientTransportError extends Error {
  readonly reason: FoundLocationTransientTransportReason;

  constructor(
    options: Readonly<{
      message: string;
      reason: FoundLocationTransientTransportReason;
    }>,
  ) {
    super(options.message);
    this.name = "FoundLocationTransientTransportError";
    this.reason = options.reason;
  }
}

type ErrorLike = {
  name?: unknown;
  code?: unknown;
  hint?: unknown;
  status?: unknown;
  statusCode?: unknown;
  message?: unknown;
  cause?: unknown;
};

function _asErrorLike(error: unknown): ErrorLike | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  return error as ErrorLike;
}

function _getDefaultIsOnline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine !== false;
}

function _isAbortError(
  options: Readonly<{ error: unknown; depth: number }>,
): boolean {
  const candidate = _asErrorLike(options.error);
  if (candidate === undefined || options.depth > MAX_CAUSE_DEPTH) {
    return false;
  }
  if (candidate.name === "AbortError" || candidate.code === "ABORT_ERR") {
    return true;
  }
  return (
    candidate.cause !== undefined &&
    _isAbortError({ error: candidate.cause, depth: options.depth + 1 })
  );
}

function _hasNonTransportServerSignal(
  options: Readonly<{ error: unknown; depth: number }>,
): boolean {
  const candidate = _asErrorLike(options.error);
  if (candidate === undefined || options.depth > MAX_CAUSE_DEPTH) {
    return false;
  }
  if (candidate.name === "PostgrestError") {
    return true;
  }
  if (
    (typeof candidate.status === "number" && candidate.status !== 0) ||
    (typeof candidate.statusCode === "number" && candidate.statusCode !== 0)
  ) {
    return true;
  }
  if (
    typeof candidate.code === "string" &&
    candidate.code.trim().length > 0 &&
    !EXPLICIT_TIMEOUT_ERROR_CODES.has(candidate.code) &&
    !EXPLICIT_NETWORK_ERROR_CODES.has(candidate.code)
  ) {
    return true;
  }
  if (typeof candidate.hint === "string" && candidate.hint.trim().length > 0) {
    return true;
  }
  return (
    candidate.cause !== undefined &&
    _hasNonTransportServerSignal({
      error: candidate.cause,
      depth: options.depth + 1,
    })
  );
}

function _getExplicitTimeoutOrNetworkReason(
  options: Readonly<{ error: unknown; depth: number }>,
): "timeout" | "network" | undefined {
  const candidate = _asErrorLike(options.error);
  if (candidate === undefined || options.depth > MAX_CAUSE_DEPTH) {
    return undefined;
  }
  if (
    candidate.name === "TimeoutError" ||
    (typeof candidate.code === "string" &&
      EXPLICIT_TIMEOUT_ERROR_CODES.has(candidate.code))
  ) {
    return "timeout";
  }
  if (
    (options.error instanceof HttpClientError &&
      options.error.kind === "network") ||
    (typeof candidate.code === "string" &&
      EXPLICIT_NETWORK_ERROR_CODES.has(candidate.code))
  ) {
    return "network";
  }
  if (candidate.cause === undefined) {
    return undefined;
  }
  return _getExplicitTimeoutOrNetworkReason({
    error: candidate.cause,
    depth: options.depth + 1,
  });
}

function _isFetchNetworkTypeError(error: unknown): boolean {
  const candidate = _asErrorLike(error);
  if (candidate === undefined) {
    return false;
  }
  const isTypeError =
    error instanceof TypeError || candidate.name === "TypeError";
  return (
    isTypeError &&
    typeof candidate.message === "string" &&
    FETCH_NETWORK_TYPE_ERROR_PATTERN.test(candidate.message.trim())
  );
}

function _rethrowSanitizedWebError(
  options: Readonly<{ error: unknown; fallbackMessage: string }>,
): never {
  const { error, fallbackMessage } = options;
  const authStatus = getHttpAuthDeniedStatusFromError(error);
  if (authStatus !== undefined) {
    const code = getVettedErrorCodeFromError({
      error,
      safeCodes: SAFE_WEB_ERROR_CODES,
    });
    throw new LocationAuthDeniedError({
      message: fallbackMessage,
      status: authStatus,
      ...(code !== undefined ? { code } : {}),
    });
  }
  const safeError = new Error(fallbackMessage);
  if (typeof error === "object" && error !== null) {
    if (
      "code" in error &&
      typeof error.code === "string" &&
      SAFE_WEB_ERROR_CODES.has(error.code)
    ) {
      Object.assign(safeError, { code: error.code });
    }
    if (
      "hint" in error &&
      typeof error.hint === "string" &&
      SAFE_RPC_HINTS.has(error.hint)
    ) {
      Object.assign(safeError, { hint: error.hint });
    }
  }
  throw safeError;
}

/**
 * Checks whether an error thrown by a found-location web read carries the
 * typed transient transport discriminator attached before sanitization.
 * Use it in catalog read layers instead of matching generic error messages.
 */
export function isTransientFoundLocationTransportError(
  error: unknown,
): error is FoundLocationTransientTransportError {
  return error instanceof FoundLocationTransientTransportError;
}

/**
 * Classifies a raw web error as a transient transport loss only when it is
 * positively identified as an explicit timeout, typed network failure, or
 * fetch `TypeError` while offline. Aborts, server/auth codes, HTTP statuses,
 * and unknown errors always return `undefined`.
 */
export function getTransientWebTransportReasonFromError(
  options: Readonly<{ error: unknown; isOnline?: boolean }>,
): FoundLocationTransientTransportReason | undefined {
  const { error } = options;
  if (
    _isAbortError({ error, depth: 0 }) ||
    _hasNonTransportServerSignal({ error, depth: 0 })
  ) {
    return undefined;
  }
  const explicitReason = _getExplicitTimeoutOrNetworkReason({
    error,
    depth: 0,
  });
  if (explicitReason === "timeout") {
    return "timeout";
  }
  const isOnline = options.isOnline ?? _getDefaultIsOnline();
  if (!isOnline && _isFetchNetworkTypeError(error)) {
    return "offline";
  }
  return explicitReason;
}

/**
 * Converts transport failures into fixed messages, retaining only vetted
 * machine-readable codes and RPC hints. When enabled for an initial read
 * request, positively identified transport loss throws a typed
 * `FoundLocationTransientTransportError` without retaining raw causes.
 */
export async function awaitSanitizedFoundLocationWebCall<T>(
  options: Readonly<{
    request: PromiseLike<T>;
    fallbackMessage: string;
    allowTransientTransportClassification?: boolean;
    isOnline?: () => boolean;
  }>,
): Promise<T> {
  try {
    return await options.request;
  } catch (error) {
    if (options.allowTransientTransportClassification === true) {
      const reason = getTransientWebTransportReasonFromError({
        error,
        isOnline: options.isOnline?.(),
      });
      if (reason !== undefined) {
        throw new FoundLocationTransientTransportError({
          message: options.fallbackMessage,
          reason,
        });
      }
    }
    _rethrowSanitizedWebError({
      error,
      fallbackMessage: options.fallbackMessage,
    });
  }
}
