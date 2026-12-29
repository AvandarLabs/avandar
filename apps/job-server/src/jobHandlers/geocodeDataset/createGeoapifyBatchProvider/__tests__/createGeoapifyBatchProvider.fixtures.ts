import { isGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { expect } from "vitest";
import type {
  GeocodeBatchErrorClassification,
  GeocodeBatchProviderError,
  GeocodeBatchProviderErrorCode,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";

/** Synthetic trusted provider base URL used across adapter tests. */
export const BASE_URL = "https://api.geoapify.test";

/** Sentinel API key that must never appear in any error or log summary. */
export const SECRET_API_KEY = "sentinel-api-key-9f4e2a";

/** Sentinel address text that must never appear in any error or log summary. */
export const SECRET_ADDRESS = "742 Evergreen Private Terrace, Lima";

/** Valid opaque provider batch identifier used across adapter tests. */
export const SECRET_BATCH_ID = "batch_opaque_9a8b7c6d";

/** Sentinel raw upstream text that must never leak through provider errors. */
export const RAW_UPSTREAM_SENTINEL = "upstream-secret-leak-token-xyz";

const DEFAULT_FORBIDDEN_SENTINELS = [
  SECRET_API_KEY,
  SECRET_ADDRESS,
  RAW_UPSTREAM_SENTINEL,
  BASE_URL,
] as const;

/** Builds a JSON `Response` with the given body and HTTP status. */
export function makeJsonResponse(
  options: Readonly<{ body: unknown; status?: number }>,
): Response {
  return new Response(JSON.stringify(options.body), {
    status: options.status ?? 200,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Builds a `Response` modeled as a manual-redirect `opaqueredirect` response
 * with `status === 0` and an optional cancellation spy on its body stream.
 */
export function makeOpaqueRedirectResponse(
  onCancel?: () => void | Promise<void>,
): Response {
  const response = new Response(
    new ReadableStream<Uint8Array>({
      cancel: () => {
        return onCancel?.();
      },
    }),
    { status: 200 },
  );
  Object.defineProperty(response, "type", { value: "opaqueredirect" });
  Object.defineProperty(response, "status", { value: 0 });
  return response;
}

/**
 * Builds a `ReadableStream` that never closes on its own so tests can verify
 * cancellation, lock release, and bounded timeouts on stalled bodies.
 */
export function makeStalledReadableStream(
  onCancel?: () => void | Promise<void>,
): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    cancel: () => {
      return onCancel?.();
    },
  });
}

/** Captures any unhandled promise rejections emitted while `run` executes. */
export async function collectUnhandledRejections(
  run: () => Promise<void>,
): Promise<unknown[]> {
  const rejections: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    rejections.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return rejections;
}

/**
 * Captures the rejected value from a promise so tests can assert exact error
 * fields and privacy redaction without rethrowing.
 */
export async function captureRejection(
  promise: Promise<unknown>,
): Promise<unknown> {
  try {
    await promise;
  } catch (caught: unknown) {
    return caught;
  }
  throw new Error("Expected promise to reject, but it fulfilled.");
}

/**
 * Asserts that `error` is a valid `GeocodeBatchProviderError` with the
 * expected classification and code, no raw `cause`, safe log metadata, and
 * zero sentinel leaks across all serialized error fields.
 */
export function expectSanitizedProviderError(
  options: Readonly<{
    error: unknown;
    classification: GeocodeBatchErrorClassification;
    code: GeocodeBatchProviderErrorCode;
    forbiddenSubstrings?: readonly string[];
  }>,
): GeocodeBatchProviderError {
  expect(isGeocodeBatchProviderError(options.error)).toBe(true);
  if (!isGeocodeBatchProviderError(options.error)) {
    throw new Error("Expected a GeocodeBatchProviderError.");
  }
  const providerError = options.error;
  expect(providerError).toBeInstanceOf(Error);
  expect(providerError.name).toBe("GeocodeBatchProviderError");
  expect(providerError.classification).toBe(options.classification);
  expect(providerError.code).toBe(options.code);
  expect("cause" in providerError).toBe(false);
  expect(providerError.cause).toBeUndefined();
  expect(describeErrorForLog(providerError)).toEqual({
    errorName: "GeocodeBatchProviderError",
    errorCode: options.code,
  });

  const inspectedSurface = [
    providerError.name,
    providerError.message,
    providerError.code,
    providerError.classification,
    providerError.stack ?? "",
    JSON.stringify(providerError),
    JSON.stringify(describeErrorForLog(providerError)),
  ].join("\n");
  const forbidden = options.forbiddenSubstrings ?? DEFAULT_FORBIDDEN_SENTINELS;
  forbidden.forEach((sentinel) => {
    expect(inspectedSurface).not.toContain(sentinel);
  });
  return providerError;
}
