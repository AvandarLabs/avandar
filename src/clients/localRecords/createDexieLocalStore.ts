import { constant } from "@avandar/utils";
import {
  assertOwner,
  findRows,
  getLocalTableFromKey,
  isOwner,
  isRowInScope,
  parseKey,
} from "@/clients/localRecords/dexieLocalTableHelpers";
import type { LocalRow } from "@/clients/localRecords/dexieLocalTableHelpers";
import type { AvaDexieDB } from "@/db/dexie/AvaDexie";
import type { LocalOwner, LocalStore } from "@avandar/sync";

type DexieStoreContext = { db: AvaDexieDB; owner: LocalOwner };

function _createUpdate({
  db,
  owner,
}: Readonly<DexieStoreContext>): LocalStore["update"] {
  return async (scope, key, change) => {
    const { table, isSharedByKey } = getLocalTableFromKey({ db, key });
    if (!isSharedByKey) {
      assertOwner({ owner, scope });
    }
    // One transaction, so that no other tab changes the row between the read
    // and the write.
    await db.transaction("rw", table, async () => {
      const current = await table.get(parseKey(key).rowId);
      if (current && !isSharedByKey) {
        assertOwner({
          owner,
          scope: { ...scope, person: current.userId as string | undefined },
        });
      }
      const row = change(current);
      if (row !== undefined) {
        await table.put(row as LocalRow);
      }
    });
  };
}

function _createReads({
  db,
  owner,
}: Readonly<DexieStoreContext>): Pick<LocalStore, "read" | "list"> {
  return {
    read: async (scope, key) => {
      const target = getLocalTableFromKey({ db, key });
      const row = await target.table.get(parseKey(key).rowId);
      return row &&
        (target.isSharedByKey ||
          (isOwner({ owner, scope }) && isRowInScope({ row, scope })))
        ? row
        : undefined;
    },
    list: async (scope, prefix) => {
      const target = getLocalTableFromKey({ db, key: prefix });
      if (!isOwner({ owner, scope }) || owner.person === undefined) {
        return [];
      }
      const { modelName, table } = target;
      const rows = await findRows({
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
  };
}

function _createRemovals({
  db,
  owner,
}: Readonly<DexieStoreContext>): Pick<LocalStore, "remove" | "removeAll"> {
  return {
    remove: async (scope, key) => {
      const { table, isSharedByKey } = getLocalTableFromKey({ db, key });
      const { rowId } = parseKey(key);
      if (isSharedByKey) {
        await table.delete(rowId);
        return;
      }
      assertOwner({ owner, scope });
      await db.transaction("rw", table, async () => {
        const existing = await table.get(rowId);
        if (existing && isRowInScope({ row: existing, scope })) {
          await table.delete(rowId);
        }
      });
    },
    removeAll: async (scope, prefix) => {
      const target = getLocalTableFromKey({ db, key: prefix });
      assertOwner({ owner, scope });
      await findRows({
        target,
        scope,
        person: owner.person as string,
        prefix,
      }).delete();
    },
  };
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
  const { owner } = options;
  const update = _createUpdate(options);
  return {
    owner,
    ..._createReads(options),
    ..._createRemovals(options),
    write: (scope, key, value) => {
      return update(scope, key, constant(value));
    },
    update,
  };
}
