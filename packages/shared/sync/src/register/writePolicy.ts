import type { CatalogColumn } from "@sync/src/register/register.types.ts";

/** Whether a person can set the column on a new row. */
export function isInsertable({
  writePolicy,
}: Readonly<Pick<CatalogColumn, "writePolicy">>): boolean {
  return writePolicy.startsWith("insert_");
}

/** Whether a person can change the column on a row that exists. */
export function isUpdatable({
  writePolicy,
}: Readonly<Pick<CatalogColumn, "writePolicy">>): boolean {
  return writePolicy === "update_only" || writePolicy.endsWith("_updatable");
}
