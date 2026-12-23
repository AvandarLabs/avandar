import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";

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

function _rethrowSanitizedWebError(
  options: Readonly<{ error: unknown; fallbackMessage: string }>,
): never {
  const { error, fallbackMessage } = options;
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
 * Converts transport failures into fixed messages, retaining only vetted
 * machine-readable codes and RPC hints.
 */
export async function awaitSanitizedFoundLocationWebCall<T>(
  options: Readonly<{ request: PromiseLike<T>; fallbackMessage: string }>,
): Promise<T> {
  try {
    return await options.request;
  } catch (error) {
    _rethrowSanitizedWebError({
      error,
      fallbackMessage: options.fallbackMessage,
    });
  }
}
