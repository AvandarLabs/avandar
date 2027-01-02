import { isPlainObject } from "@avandar/utils";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.types.ts";
import type { CopyDraft } from "@sync/src/conflicts/conflicts.types.ts";

/** The name under which the server keeps a whole deleted record. */
const WHOLE_RECORD = "$row";

/**
 * Turns a kept version of a whole deleted record into a draft to copy. Returns
 * undefined for every other version, such as one field or a list of records
 * that were deleted with their parent.
 *
 * @param version A stored row of `sync_replaced_versions`. Its `deletion_id` is
 *   the proof of the deletion.
 */
export function getCopyDraftFromKeptVersion(
  version: SyncRow,
): Omit<CopyDraft, "intention"> | undefined {
  const { table_id: table, value } = version;
  return version.field_name === WHOLE_RECORD &&
    typeof version.deletion_id === "string" &&
    typeof table === "string" &&
    isPlainObject(value)
    ? { table, deletedRecord: value }
    : undefined;
}
