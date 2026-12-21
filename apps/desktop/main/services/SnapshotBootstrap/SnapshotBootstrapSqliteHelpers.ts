/*
 * Low-level SQLite inspection and row-insertion helpers shared inside
 * SnapshotBootstrap.
 */

import type { AvaSqliteDatabase } from "../SqliteService/Sqlite";
import type { SQLQueryBindings } from "bun:sqlite";

/**
 * Quotes a SQLite identifier with double quotes, escaping any embedded quotes.
 *
 * Used by `SnapshotBootstrap` when building dynamic table and column queries.
 */
export function quoteSqliteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/**
 * Lists every table currently present in the local SQLite database so
 * `SnapshotBootstrap` can skip dropped tables and guard local metadata queries.
 */
export function listLocalSqliteTables(db: AvaSqliteDatabase): Set<string> {
  const rows = db
    .query<{ name: string }, []>(
      "select name from sqlite_master where type='table'",
    )
    .all();
  return new Set(
    rows.map((row) => {
      return row.name;
    }),
  );
}

/**
 * Counts the rows currently stored in a local SQLite table for
 * `SnapshotBootstrap`.
 */
export function readSqliteRowCount(
  options: Readonly<{ db: AvaSqliteDatabase; table: string }>,
): number {
  const row = options.db
    .query<{ c: number }, []>(
      `select count(*) as c from ${quoteSqliteIdent(options.table)}`,
    )
    .get();
  return row?.c ?? 0;
}

/**
 * Reads a single-value SQLite `PRAGMA` result so `SnapshotBootstrap` can
 * restore caller-configured pragmas after a run.
 */
export function readSqlitePragma(
  options: Readonly<{ db: AvaSqliteDatabase; name: string }>,
): unknown {
  const row = options.db.query(`pragma ${options.name};`).get() as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    return undefined;
  }
  return Object.values(row)[0];
}

/**
 * Runs an async task with SQLite foreign-key enforcement suspended when it was
 * enabled on entry, restoring `PRAGMA foreign_keys = ON` in `finally`.
 *
 * Called by `SnapshotBootstrap` so tables can be mirrored in any order.
 */
export async function runWithSqliteForeignKeysSuspended(
  options: Readonly<{
    db: AvaSqliteDatabase;
    onStart: () => void;
    onDone: () => void;
    task: () => Promise<void>;
  }>,
): Promise<void> {
  const { db, onStart, onDone, task } = options;
  const fkPragmaWasOn = readSqlitePragma({ db, name: "foreign_keys" }) === 1;
  if (fkPragmaWasOn) {
    db.run("pragma foreign_keys = OFF;");
  }
  onStart();
  try {
    await task();
  } finally {
    if (fkPragmaWasOn) {
      db.run("pragma foreign_keys = ON;");
    }
    onDone();
  }
}

function _readGeneratedColumnNames(
  options: Readonly<{ db: AvaSqliteDatabase; table: string }>,
): Set<string> {
  const columns = options.db
    .query<{ hidden: number; name: string }, []>(
      `pragma table_xinfo(${quoteSqliteIdent(options.table)});`,
    )
    .all();
  return new Set(
    columns.flatMap((column) => {
      return column.hidden < 2 ? [] : [column.name];
    }),
  );
}

function _bindValues(values: readonly unknown[]): SQLQueryBindings[] {
  return values.map((value) => {
    if (value === null || value === undefined) {
      return null;
    }
    if (typeof value === "boolean") {
      return value ? 1 : 0;
    }
    if (typeof value === "object" && !(value instanceof Date)) {
      return JSON.stringify(value);
    }
    return value as SQLQueryBindings;
  });
}

/**
 * Inserts dense Supabase REST rows into a local SQLite table inside the
 * caller's active transaction, omitting generated columns and coercing JSON
 * objects and booleans for `bun:sqlite`.
 *
 * Called by `SnapshotBootstrap` for both one-shot table fills and atomic
 * location-mirror replacements.
 */
export function insertRowsInActiveTransaction(
  options: Readonly<{
    db: AvaSqliteDatabase;
    table: string;
    rows: ReadonlyArray<Record<string, unknown>>;
  }>,
): void {
  const { db, table, rows } = options;
  if (rows.length === 0) {
    return;
  }
  const generatedColumnNames = _readGeneratedColumnNames({ db, table });
  const columnNames = Object.keys(rows[0]!).filter((columnName) => {
    return !generatedColumnNames.has(columnName);
  });
  const columnsClause = columnNames.map(quoteSqliteIdent).join(", ");
  const placeholders = columnNames
    .map(() => {
      return "?";
    })
    .join(", ");
  const stmt = db.prepare(
    `insert into ${quoteSqliteIdent(table)} (${columnsClause}) values (${placeholders})`,
  );

  rows.forEach((row) => {
    stmt.run(
      ..._bindValues(
        columnNames.map((columnName) => {
          return row[columnName] ?? null;
        }),
      ),
    );
  });
}
