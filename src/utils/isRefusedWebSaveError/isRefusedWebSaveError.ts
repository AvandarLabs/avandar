import { SyncApplyError } from "$/RdbCrudClient/SyncApplyError";

/** The reasons that leave open whether the change is stored. */
const UNKNOWN_OUTCOME_REASONS: ReadonlySet<string> = new Set([
  "id_reused",
  "unconfirmed",
]);

/**
 * Says whether the web server refused a save, so that nothing was stored and
 * the `reason` of the error says why.
 */
export function isRefusedWebSaveError(error: unknown): error is SyncApplyError {
  return (
    error instanceof SyncApplyError &&
    !UNKNOWN_OUTCOME_REASONS.has(error.reason)
  );
}
