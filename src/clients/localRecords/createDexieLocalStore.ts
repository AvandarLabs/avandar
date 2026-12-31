import { LocalStoreError } from "@avandar/sync";
import type { AvaDexieDB } from "@/db/dexie/AvaDexie";
import type { LocalOwner, LocalScope, LocalStore } from "@avandar/sync";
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

type LocalRow = Record<string, unknown>;

type LocalTable = {
  modelName: string;
  table: Table<LocalRow, string>;
  isSharedByKey: boolean;
};

/** Splits a key or a prefix, `<model name>/<row ID>`, at its first slash. */
function _parseKey(key: string): { modelName: string; rowId: string } {
  const slashIndex = key.indexOf("/");
  return {
    modelName: key.slice(0, slashIndex),
    rowId: key.slice(slashIndex + 1),
  };
}

function _getLocalTable(db: AvaDexieDB, key: string): LocalTable {
  const { modelName } = _parseKey(key);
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

function _isOwner(
  owner: Readonly<LocalOwner>,
  scope: Readonly<LocalScope>,
): boolean {
  return (
    owner.person !== undefined &&
    scope.person === owner.person &&
    scope.project === owner.project
  );
}

function _assertOwner(
  owner: Readonly<LocalOwner>,
  scope: Readonly<LocalScope>,
): void {
  if (!_isOwner(owner, scope)) {
    throw new LocalStoreError({
      code: owner.person === undefined ? "no_person" : "wrong_person",
      message: "This record does not belong to the signed-in person.",
    });
  }
}

function _isRowInScope(row: LocalRow, scope: Readonly<LocalScope>): boolean {
  return (
    row.userId === scope.person &&
    (scope.workspace === undefined || row.workspaceId === scope.workspace)
  );
}

/**
 * Finds the person's rows under a prefix. Rows that name nobody are not in
 * the `userId` index, so they are never found.
 */
function _findRows(options: {
  target: LocalTable;
  scope: Readonly<LocalScope>;
  person: string;
  prefix: string;
}): Collection<LocalRow, string> {
  const { target, scope, person, prefix } = options;
  const { rowId } = _parseKey(prefix);
  const keyPath = String(target.table.schema.primKey.keyPath);
  return target.table
    .where("userId")
    .equals(person)
    .filter((row) => {
      return (
        _isRowInScope(row, scope) && String(row[keyPath]).startsWith(rowId)
      );
    });
}

/**
 * Creates the web app's store of local records, open for one owner, over the
 * Dexie tables of the browser database. `getLocalStore` opens it for the
 * signed-in person.
 *
 * The database belongs to one web address and therefore to one project, so
 * the rows do not name a project.
 */
export function createDexieLocalStore(
  options: Readonly<{ db: AvaDexieDB; owner: LocalOwner }>,
): LocalStore {
  const { db, owner } = options;
  const update: LocalStore["update"] = async (scope, key, change) => {
    const { table, isSharedByKey } = _getLocalTable(db, key);
    if (!isSharedByKey) {
      _assertOwner(owner, scope);
    }
    // One transaction, so that no other tab changes the row between the read
    // and the write.
    await db.transaction("rw", table, async () => {
      const current = await table.get(_parseKey(key).rowId);
      if (current && !isSharedByKey) {
        _assertOwner(owner, {
          ...scope,
          person: current.userId as string | undefined,
        });
      }
      const row = change(current);
      if (row !== undefined) {
        await table.put(row as LocalRow);
      }
    });
  };
  return {
    owner,
    read: async (scope, key) => {
      const target = _getLocalTable(db, key);
      const row = await target.table.get(_parseKey(key).rowId);
      return row &&
        (target.isSharedByKey ||
          (_isOwner(owner, scope) && _isRowInScope(row, scope)))
        ? row
        : undefined;
    },
    write: (scope, key, value) => {
      return update(scope, key, () => {
        return value;
      });
    },
    update,
    list: async (scope, prefix) => {
      const target = _getLocalTable(db, prefix);
      if (!_isOwner(owner, scope) || owner.person === undefined) {
        return [];
      }
      const { modelName, table } = target;
      const rows = await _findRows({
        target,
        scope,
        person: owner.person,
        prefix,
      }).toArray();
      return rows.map((row) => {
        const rowId = String(row[String(table.schema.primKey.keyPath)]);
        return { key: `${modelName}/${rowId}`, value: row };
      });
    },
    remove: async (scope, key) => {
      const { table, isSharedByKey } = _getLocalTable(db, key);
      const { rowId } = _parseKey(key);
      if (isSharedByKey) {
        await table.delete(rowId);
        return;
      }
      _assertOwner(owner, scope);
      await db.transaction("rw", table, async () => {
        const existing = await table.get(rowId);
        if (existing && _isRowInScope(existing, scope)) {
          await table.delete(rowId);
        }
      });
    },
    removeAll: async (scope, prefix) => {
      const target = _getLocalTable(db, prefix);
      _assertOwner(owner, scope);
      await _findRows({
        target,
        scope,
        person: owner.person as string,
        prefix,
      }).delete();
    },
  };
}
