import type { Dexie } from "dexie";

/** The store names IndexedDB physically holds, as opposed to Dexie's schema. */
export function readStoredTableNames(db: Dexie): readonly string[] {
  return Array.from(db.backendDB().objectStoreNames);
}

/**
 * The key path IndexedDB physically stored for a table.
 *
 * `table.schema.primKey.keyPath` only reports the schema Dexie *declared*, so
 * it shows the intended key even when the upgrade never reached the backing
 * store. Reading the object store from the same open connection is the only
 * way to prove the store was really rebuilt.
 */
export function readStoredKeyPath(
  options: Readonly<{ db: Dexie; tableName: string }>,
): string | readonly string[] | null {
  const { db, tableName } = options;
  return db.backendDB().transaction(tableName).objectStore(tableName).keyPath;
}
