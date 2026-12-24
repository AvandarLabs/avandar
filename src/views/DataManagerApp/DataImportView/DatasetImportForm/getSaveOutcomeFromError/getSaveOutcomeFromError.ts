import type { DatasetSaveOutcome } from "../DatasetImportForm.types";

// SQLSTATE classes and PostgREST groups that answer only a request which wrote
// nothing, apart from `UNCERTAIN_CODES`: data, constraint, permission or
// `raise` errors, and requests refused before they ran.
const REFUSED_CODE_PATTERN = /^(?:(?:22|23|42|P0)[0-9A-Z]{3}|PGRST[123]\d\d)$/;

// Codes in those groups that can still follow a write:
// - 23505: the row id is chosen on this device, so a duplicate means the server
//   may already hold this dataset.
// - PGRST103, PGRST111, PGRST112: PostgREST can raise these while it builds the
//   response, after the transaction has committed.
const UNCERTAIN_CODES: ReadonlySet<string> = new Set([
  "23505",
  "PGRST103",
  "PGRST111",
  "PGRST112",
]);

function _getDatabaseCode(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  if (typeof cause !== "object" || cause === null || !("code" in cause)) {
    return undefined;
  }
  return typeof cause.code === "string" ? cause.code : undefined;
}

/**
 * Classifies a failed dataset save. `DatasetImportForm` uses the outcome so the
 * importer discards its local rows only when the server cannot be holding the
 * dataset, and `useSaveDataset` uses it to refresh the dataset and column lists
 * when the server may be holding it. Anything that does not prove the server
 * lacks the dataset is `"unknown"`, including some database refusals.
 */
export function getSaveOutcomeFromError(
  error: unknown,
): Exclude<DatasetSaveOutcome, "saved"> {
  const code = _getDatabaseCode(error);
  const isRefused =
    code !== undefined &&
    !UNCERTAIN_CODES.has(code) &&
    REFUSED_CODE_PATTERN.test(code);
  return isRefused ? "rejected" : "unknown";
}
