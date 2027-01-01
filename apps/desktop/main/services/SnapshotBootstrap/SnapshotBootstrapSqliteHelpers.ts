import type { AvaSqliteDatabase } from "../SqliteService/Sqlite";
import type { SQLQueryBindings } from "bun:sqlite";

function _makeQuotedSqliteIdentFromName(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function _listLocalSqliteTables(db: AvaSqliteDatabase): Set<string> {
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

function _readSqliteRowCount(
  options: Readonly<{ db: AvaSqliteDatabase; table: string }>,
): number {
  const row = options.db
    .query<{ sqliteRowCount: number }, []>(
      `select count(*) as sqliteRowCount from ${_makeQuotedSqliteIdentFromName(options.table)}`,
    )
    .get();
  return row?.sqliteRowCount ?? 0;
}

function _readSqlitePragma(
  options: Readonly<{ db: AvaSqliteDatabase; name: string }>,
): unknown {
  const row: unknown = options.db.query(`pragma ${options.name};`).get();
  if (typeof row !== "object" || row === null) {
    return undefined;
  }
  return Object.values(row)[0];
}

function _runWithSqliteForeignKeysSuspended<T>(
  options: Readonly<{ db: AvaSqliteDatabase; task: () => T }>,
): T {
  const { db, task } = options;
  const foreignKeysPragmaWasOn =
    _readSqlitePragma({ db, name: "foreign_keys" }) === 1;
  if (foreignKeysPragmaWasOn) {
    db.run("pragma foreign_keys = OFF;");
  }
  try {
    return task();
  } finally {
    if (foreignKeysPragmaWasOn) {
      db.run("pragma foreign_keys = ON;");
    }
  }
}

function _readGeneratedColumnNames(
  options: Readonly<{ db: AvaSqliteDatabase; table: string }>,
): Set<string> {
  const columns = options.db
    .query<{ hidden: number; name: string }, []>(
      `pragma table_xinfo(${_makeQuotedSqliteIdentFromName(options.table)});`,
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

function _insertRowsInActiveTransaction(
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
  const columnsClause = columnNames
    .map(_makeQuotedSqliteIdentFromName)
    .join(", ");
  const placeholders = columnNames
    .map(() => {
      return "?";
    })
    .join(", ");
  const insertStatement = db.prepare(
    `insert into ${_makeQuotedSqliteIdentFromName(table)} (${columnsClause}) values (${placeholders})`,
  );

  rows.forEach((row) => {
    insertStatement.run(
      ..._bindValues(
        columnNames.map((columnName) => {
          const value = row[columnName] ?? null;
          if (
            (table === "data_pages" && columnName === "config") ||
            (table === "data_pages__drafts" &&
              columnName === "original_config" &&
              value !== null)
          ) {
            return JSON.stringify(value);
          }
          return value;
        }),
      ),
    );
  });
}

/**
 * Low-level SQLite inspection and row-insertion helpers used by
 * `SnapshotBootstrap`, `SnapshotBootstrapLocationMirror`, and
 * `clearDraftsOfAnotherAccount` when reading local tables and writing
 * snapshot rows.
 */
export const SnapshotBootstrapSqliteHelpers = {
  /**
   * Quotes a SQLite identifier with double quotes, escaping any embedded
   * quotes.
   *
   * Called by `SnapshotBootstrapLocationMirror` and
   * `clearDraftsOfAnotherAccount` when building dynamic table queries.
   */
  makeQuotedSqliteIdentFromName: _makeQuotedSqliteIdentFromName,

  /**
   * Lists every table currently present in the local SQLite database so
   * `SnapshotBootstrap` can skip dropped tables and
   * `SnapshotBootstrapLocationMirror` and `clearDraftsOfAnotherAccount` can
   * guard local metadata queries.
   */
  listLocalSqliteTables: _listLocalSqliteTables,

  /**
   * Counts the rows currently stored in a local SQLite table for
   * `SnapshotBootstrap`.
   */
  readSqliteRowCount: _readSqliteRowCount,

  /**
   * Reads a single-value SQLite `PRAGMA` result so
   * `runWithSqliteForeignKeysSuspended` can restore caller-configured
   * pragmas after a run.
   */
  readSqlitePragma: _readSqlitePragma,

  /**
   * Runs a synchronous SQLite callback with foreign-key enforcement
   * suspended when it was enabled on entry, restoring
   * `PRAGMA foreign_keys = ON` in `finally` before returning.
   *
   * Called by `SnapshotBootstrap` and `SnapshotBootstrapLocationMirror`
   * around each individual synchronous SQLite transaction so
   * `PRAGMA foreign_keys` is never left disabled across awaits.
   */
  runWithSqliteForeignKeysSuspended: _runWithSqliteForeignKeysSuspended,

  /**
   * Inserts dense Supabase rows into SQLite in the caller's transaction.
   * Omits generated columns and converts JSON and booleans for `bun:sqlite`.
   * Page configs and non-null draft original configs keep their JSON types.
   * Null draft original configs remain SQL NULL.
   *
   * Called by `SnapshotBootstrap` for one-shot table fills and by
   * `SnapshotBootstrapLocationMirror` for atomic location-mirror
   * replacements.
   */
  insertRowsInActiveTransaction: _insertRowsInActiveTransaction,
};
