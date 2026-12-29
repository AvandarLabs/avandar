import { executeJobStoreRpc } from "@job-server/jobStore/createSupabaseJobStore/executeJobStoreRpc";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
import type { JobStoreRpcResponse } from "@job-server/jobStore/createSupabaseJobStore/executeJobStoreRpc";

/** Default per-RPC timeout in milliseconds for geocoding store operations. */
export const DEFAULT_GEOCODE_RPC_TIMEOUT_MS = 10_000;

/**
 * Closed allowlist of error codes emitted by geocoding store operations so
 * raw Postgres or PostgREST errors never leak into structured logs.
 */
export type GeocodeStoreErrorCode =
  | "aborted"
  | "timeout"
  | "invalid_response"
  | "rpc_failed"
  | "location_invalid";

/**
 * Sanitized error thrown by geocoding store and receipt reconciliation calls.
 * Carries only a fixed name, fixed message, and allowlisted code.
 */
export type GeocodeStoreError = Error & {
  name: "GeocodeStoreError";
  code: GeocodeStoreErrorCode;
};

const GEOCODE_STORE_ERROR_MESSAGES: Record<GeocodeStoreErrorCode, string> = {
  aborted: "The geocoding store operation was aborted.",
  timeout: "The geocoding store operation timed out.",
  invalid_response: "The geocoding store returned an invalid response.",
  rpc_failed: "The geocoding store operation failed.",
  location_invalid: "The geocoding location results were rejected as invalid.",
};

type ExecuteGeocodeStoreRpcOptions = {
  operation: string;
  rpcTimeoutMs: number;
  callerSignal?: AbortSignal;
  allowLocationInvalid?: boolean;
  call: (effectiveSignal: AbortSignal) => PromiseLike<JobStoreRpcResponse>;
};

/**
 * Creates a sanitized `GeocodeStoreError` carrying only a fixed name, fixed
 * message, and allowlisted error code.
 *
 * Used by `GeocodeStoreResponseParsers`, `createSupabaseGeocodeDatasetStore`,
 * and `reconcileGeocodeSubmission` before errors reach `describeErrorForLog`.
 */
export function createGeocodeStoreError(
  code: GeocodeStoreErrorCode,
): GeocodeStoreError {
  return Object.assign(new Error(GEOCODE_STORE_ERROR_MESSAGES[code]), {
    name: "GeocodeStoreError" as const,
    code,
  });
}

async function _raceRpcWithSignal(
  options: Readonly<{
    call: (effectiveSignal: AbortSignal) => PromiseLike<JobStoreRpcResponse>;
    effectiveSignal: AbortSignal;
  }>,
): Promise<JobStoreRpcResponse> {
  const request = Promise.resolve(options.call(options.effectiveSignal));
  const raced = await AbortRaceHelpers.awaitOrAbort({
    promise: request,
    signal: options.effectiveSignal,
  });
  if (raced.aborted) {
    void request.then(
      () => {},
      () => {},
    );
    throw new DOMException("Aborted", "AbortError");
  }
  return raced.value;
}

function _mapCaughtErrorToGeocodeStoreError(
  options: Readonly<{ error: unknown; allowLocationInvalid: boolean }>,
): GeocodeStoreError {
  const errorCode =
    options.error instanceof Error &&
    "code" in options.error &&
    typeof options.error.code === "string"
      ? options.error.code
      : undefined;
  if (errorCode === "timeout") {
    return createGeocodeStoreError("timeout");
  }
  if (errorCode === "aborted") {
    return createGeocodeStoreError("aborted");
  }
  if (
    options.allowLocationInvalid &&
    (errorCode === "22023" || errorCode === "location_invalid")
  ) {
    return createGeocodeStoreError("location_invalid");
  }
  return createGeocodeStoreError("rpc_failed");
}

/**
 * Executes one geocoding RPC through `executeJobStoreRpc` with pre-call and
 * post-await abort guards, non-cooperative promise racing, and allowlisted
 * error sanitization.
 *
 * Called by `createSupabaseGeocodeDatasetStore` and
 * `reconcileGeocodeSubmission`.
 */
export async function executeGeocodeStoreRpc(
  options: Readonly<ExecuteGeocodeStoreRpcOptions>,
): Promise<unknown> {
  if (options.callerSignal?.aborted) {
    throw createGeocodeStoreError("aborted");
  }
  let data: unknown;
  try {
    data = await executeJobStoreRpc({
      operation: options.operation,
      rpcTimeoutMs: options.rpcTimeoutMs,
      callerSignal: options.callerSignal,
      call: (effectiveSignal) => {
        return _raceRpcWithSignal({ call: options.call, effectiveSignal });
      },
    });
  } catch (error) {
    throw _mapCaughtErrorToGeocodeStoreError({
      error,
      allowLocationInvalid: options.allowLocationInvalid ?? false,
    });
  }
  if (options.callerSignal?.aborted) {
    throw createGeocodeStoreError("aborted");
  }
  return data;
}
