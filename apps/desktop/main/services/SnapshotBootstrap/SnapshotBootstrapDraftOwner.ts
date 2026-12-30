import { SnapshotBootstrapSqliteHelpers } from "./SnapshotBootstrapSqliteHelpers";
import type { AvaSqliteDatabase } from "../SqliteService/Sqlite";

const DRAFTS_TABLE = "data_pages__drafts";
const OWNER_TABLE = "_data_page_drafts_owner";

/**
 * Deletes drafts left by another account and remembers whose drafts are here.
 * Called by `SnapshotBootstrap.bootstrapSnapshotIfNeeded` before fetching
 * drafts, and by `onPrepareAuthenticatedSession` and `onOfflineSessionRestored`
 * before showing a session. The same person keeps their local edits, and
 * another account cannot open their unpublished pages. Local-creation records
 * follow the same account ownership as the drafts.
 */
export function clearDraftsOfAnotherAccount(
  options: Readonly<{ db: AvaSqliteDatabase; accountId: string | undefined }>,
): void {
  const { db, accountId } = options;
  if (accountId === undefined) {
    return;
  }

  const ownerTable =
    SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(OWNER_TABLE);
  const transaction = db.transaction(() => {
    db.run(`
      create table if not exists ${ownerTable} (
        singleton integer primary key check (singleton = 1),
        account_id text not null
      );
    `);
    // Local creation is recorded separately from remotely mirrored pages.
    db.run(`
      create table if not exists _data_pages_local (
        data_page_id text primary key not null,
        account_id text not null
      );
    `);
    const owner = db
      .query<{ account_id: string }, []>(
        `select account_id from ${ownerTable} where singleton = 1;`,
      )
      .get();
    if (owner?.account_id === accountId) {
      return;
    }

    if (
      SnapshotBootstrapSqliteHelpers.listLocalSqliteTables(db).has(DRAFTS_TABLE)
    ) {
      db.run(
        `delete from ${SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(DRAFTS_TABLE)};`,
      );
    }
    db.run("delete from _data_pages_local;");
    db.run(
      `insert or replace into ${ownerTable} (singleton, account_id) values (1, ?);`,
      [accountId],
    );
  });
  transaction();
}
