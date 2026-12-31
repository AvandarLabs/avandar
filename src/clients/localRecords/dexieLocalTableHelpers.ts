import { LocalStoreError } from "@avandar/sync";
import type { AvaDexieDB } from "@/db/dexie/AvaDexie";
import type { LocalOwner, LocalScope } from "@avandar/sync";
import type { Collection, Table } from "dexie";

/**
 * The models this store keeps, each in the Dexie table of its name, and
 * whether a row can be read and written by its key whoever it names.
 *
 * That is true for `LocalDataset` only. Its row is the dataset's file, a
 * browser has one per dataset, and it can hold the only copy. A person
 * reaches it through a dataset that the server lets them open.
 */
const IS_SHARED_BY_KEY = {
  ClarificationAuditEntry: false,
  ConsentAuditEntry: false,
  LocalDataset: true,
} as const;

/** A row of a local record table. */
export type LocalRow = Record<string, unknown>;

type LocalTable = {
  modelName: string;
  table: Table<LocalRow, string>;
  isSharedByKey: boolean;
};

/** Splits a key or a prefix, `<model name>/<row ID>`, at its first slash. */
export function parseKey(key: string): { modelName: string; rowId: string } {
  const slashIndex = key.indexOf("/");
  return {
    modelName: key.slice(0, slashIndex),
    rowId: key.slice(slashIndex + 1),
  };
}

/** Returns the table of the model that a key names. */
export function getLocalTableFromKey(
  options: Readonly<{ db: AvaDexieDB; key: string }>,
): LocalTable {
  const { db, key } = options;
  const { modelName } = parseKey(key);
  if (!Object.hasOwn(IS_SHARED_BY_KEY, modelName)) {
    throw new LocalStoreError({
      code: "unknown_record_type",
      message: "The browser database has no table for these records.",
    });
  }
  return {
    modelName,
    table: db.table<LocalRow, string>(modelName),
    isSharedByKey: IS_SHARED_BY_KEY[modelName as keyof typeof IS_SHARED_BY_KEY],
  };
}

/** Tells whether a scope belongs to the owner of a store. */
export function isOwner(
  options: Readonly<{
    owner: Readonly<LocalOwner>;
    scope: Readonly<LocalScope>;
  }>,
): boolean {
  const { owner, scope } = options;
  return (
    owner.person !== undefined &&
    scope.person === owner.person &&
    scope.project === owner.project
  );
}

/** Throws unless a scope belongs to the owner of a store. */
export function assertOwner(
  options: Readonly<{
    owner: Readonly<LocalOwner>;
    scope: Readonly<LocalScope>;
  }>,
): void {
  const { owner, scope } = options;
  if (!isOwner({ owner, scope })) {
    throw new LocalStoreError({
      code: owner.person === undefined ? "no_person" : "wrong_person",
      message: "This record does not belong to the signed-in person.",
    });
  }
}

/** Tells whether a row belongs to the person and workspace of a scope. */
export function isRowInScope(
  options: Readonly<{ row: LocalRow; scope: Readonly<LocalScope> }>,
): boolean {
  const { row, scope } = options;
  return (
    row.userId === scope.person &&
    (scope.workspace === undefined || row.workspaceId === scope.workspace)
  );
}

/**
 * Finds the person's rows under a prefix. Rows that name nobody are not in
 * the `userId` index, so they are never found.
 */
export function findRows(
  options: Readonly<{
    target: LocalTable;
    scope: Readonly<LocalScope>;
    person: string;
    prefix: string;
  }>,
): Collection<LocalRow, string> {
  const { target, scope, person, prefix } = options;
  const { rowId } = parseKey(prefix);
  const keyPath = String(target.table.schema.primKey.keyPath);
  return target.table
    .where("userId")
    .equals(person)
    .filter((row) => {
      return (
        isRowInScope({ row, scope }) && String(row[keyPath]).startsWith(rowId)
      );
    });
}
