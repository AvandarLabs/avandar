import type { CatalogColumn } from "@sync/src/register/register.types.ts";

/** Whether a person can set the column on a new row. */
function _isInsertable({
  writePolicy,
}: Readonly<Pick<CatalogColumn, "writePolicy">>): boolean {
  return writePolicy.startsWith("insert_");
}

/** Whether a person can change the column on a row that exists. */
function _isUpdatable({
  writePolicy,
}: Readonly<Pick<CatalogColumn, "writePolicy">>): boolean {
  return writePolicy === "update_only" || writePolicy.endsWith("_updatable");
}

/** What a person can write in a column, by its write policy. */
export const WritePolicy = {
  /** Whether a new record can set a column. */
  isInsertable: _isInsertable,
  /** Whether an edit can change a column. */
  isUpdatable: _isUpdatable,
};
