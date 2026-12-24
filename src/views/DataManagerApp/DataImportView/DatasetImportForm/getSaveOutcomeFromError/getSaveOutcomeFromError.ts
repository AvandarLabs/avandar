import type { DatasetSaveOutcome } from "../DatasetImportForm.types";

// SQLSTATE classes and PostgREST groups that answer only a request which wrote
// nothing: data, constraint, permission or `raise` errors, and requests refused
// before they ran.
const REFUSED_CODE_PATTERN = /^(?:(?:22|23|42|P0)[0-9A-Z]{3}|PGRST[123]\d\d)$/;

// The row id is chosen on this device, so a duplicate means the server may
// already hold this dataset.
const UNIQUE_VIOLATION_CODE = "23505";

function _getDatabaseCode(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  if (typeof cause !== "object" || cause === null || !("code" in cause)) {
    return undefined;
  }
  return typeof cause.code === "string" ? cause.code : undefined;
}

/**
 * Classifies a failed dataset save for `DatasetImportForm`, so the importer
 * discards its local rows only when the server cannot be holding the dataset.
 * Anything short of a database refusal is `"unknown"`.
 */
export function getSaveOutcomeFromError(
  error: unknown,
): Exclude<DatasetSaveOutcome, "saved"> {
  const code = _getDatabaseCode(error);
  const isRefused =
    code !== undefined &&
    code !== UNIQUE_VIOLATION_CODE &&
    REFUSED_CODE_PATTERN.test(code);
  return isRefused ? "rejected" : "unknown";
}
