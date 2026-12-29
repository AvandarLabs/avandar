import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

/**
 * Closed failure classification emitted by `GeocodeBatchProvider` methods so
 * callers can tell pre-dispatch validation errors, certified refusals,
 * post-dispatch ambiguity, and batch read failures apart.
 */
export type GeocodeBatchErrorClassification =
  | "not_dispatched"
  | "refused"
  | "ambiguous"
  | "read_failed";

/**
 * Closed allowlist of machine-readable error codes safe for structured logs
 * and handler decisions. Values never repeat inputs or upstream details.
 */
export type GeocodeBatchProviderErrorCode =
  | "geoapify_not_dispatched"
  | "geoapify_refused"
  | "geoapify_ambiguous"
  | "geoapify_timeout"
  | "geoapify_aborted"
  | "geoapify_redirect"
  | "geoapify_http_error"
  | "geoapify_invalid_response"
  | "geoapify_network_error";

/**
 * Sanitized error thrown by `GeocodeBatchProvider` calls. Carries only a fixed
 * name, fixed message, allowlisted code, and closed failure classification,
 * without any raw upstream error, credentials, URLs, or address text.
 */
export type GeocodeBatchProviderError = Error & {
  name: "GeocodeBatchProviderError";
  code: GeocodeBatchProviderErrorCode;
  classification: GeocodeBatchErrorClassification;
};

/**
 * Batch geocoding provider contract used by dataset geocoding handlers to
 * submit address batches and poll their results without provider lock-in.
 */
export type GeocodeBatchProvider = {
  /** Submits a batch of address texts and returns the provider batch ID. */
  submitBatch: (
    options: Readonly<{
      texts: readonly string[];
      countryCode: string;
      language: string;
      signal?: AbortSignal;
    }>,
  ) => Promise<{ batchId: string }>;
  /** Reads a batch by ID. Returns `undefined` while the batch is pending. */
  readBatch: (
    options: Readonly<{ batchId: string; signal?: AbortSignal }>,
  ) => Promise<GeocodeLookupResult[] | undefined>;
};

const ERROR_MESSAGES: Record<GeocodeBatchProviderErrorCode, string> = {
  geoapify_not_dispatched:
    "The batch geocoding request was rejected before dispatch.",
  geoapify_refused: "The batch geocoding provider refused the request.",
  geoapify_ambiguous:
    "The batch geocoding submission outcome could not be confirmed.",
  geoapify_timeout: "The batch geocoding request timed out.",
  geoapify_aborted: "The batch geocoding request was aborted.",
  geoapify_redirect:
    "The batch geocoding provider returned an unexpected redirect.",
  geoapify_http_error: "The batch geocoding provider returned an error status.",
  geoapify_invalid_response:
    "The batch geocoding provider returned an invalid response.",
  geoapify_network_error: "The batch geocoding provider could not be reached.",
};

const VALID_ERROR_CODES: ReadonlySet<string> = new Set(
  Object.keys(ERROR_MESSAGES),
);

const VALID_CLASSIFICATION_MAP: Record<GeocodeBatchErrorClassification, true> =
  {
    not_dispatched: true,
    refused: true,
    ambiguous: true,
    read_failed: true,
  };

const VALID_CLASSIFICATIONS: ReadonlySet<string> = new Set(
  Object.keys(VALID_CLASSIFICATION_MAP),
);

/**
 * Creates a sanitized `GeocodeBatchProviderError` carrying only a fixed safe
 * message, allowlisted code, and closed failure classification.
 *
 * Used by batch provider adapters so raw upstream errors, secrets, URLs, and
 * address texts never escape provider boundaries.
 */
export function createGeocodeBatchProviderError(
  options: Readonly<{
    code: GeocodeBatchProviderErrorCode;
    classification: GeocodeBatchErrorClassification;
  }>,
): GeocodeBatchProviderError {
  return Object.assign(new Error(ERROR_MESSAGES[options.code]), {
    name: "GeocodeBatchProviderError" as const,
    code: options.code,
    classification: options.classification,
  });
}

/**
 * Checks whether an unknown thrown value is a valid
 * `GeocodeBatchProviderError` with an allowlisted code and classification.
 *
 * Used by batch runners and polling callers to branch on provider failure
 * classifications without trusting arbitrary thrown objects.
 */
export function isGeocodeBatchProviderError(
  error: unknown,
): error is GeocodeBatchProviderError {
  return (
    error instanceof Error &&
    error.name === "GeocodeBatchProviderError" &&
    "code" in error &&
    typeof error.code === "string" &&
    VALID_ERROR_CODES.has(error.code) &&
    "classification" in error &&
    typeof error.classification === "string" &&
    VALID_CLASSIFICATIONS.has(error.classification)
  );
}
