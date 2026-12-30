/*
 * SQLite integration coverage for account-scoped drafts and one-shot snapshot
 * fills that preserve edits made on this computer.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SYNCABLE_TABLES } from "../../../../sync/syncable-tables";
import { SnapshotBootstrap } from "../SnapshotBootstrap";
import { clearDraftsOfAnotherAccount } from "../SnapshotBootstrapDraftOwner";
import {
  makeRest,
  makeSampleDatasetA,
  openLocationMirrorTestDb,
  readDatasetRows,
} from "./SnapshotBootstrap.fixtures";
import type { AvaSqliteDatabase } from "../../SqliteService/Sqlite";

const DRAFT_ROW = {
  data_page_id: "page-a",
  document: '{"title":"Meals"}',
  revision: 1,
};

function _createDraftsTable(db: AvaSqliteDatabase): void {
  db.run(`
    create table data_pages__drafts (
      data_page_id text primary key not null,
      document text not null,
      revision integer not null
    );
  `);
}

function _insertDraft(db: AvaSqliteDatabase): void {
  db.run(
    "insert into data_pages__drafts (data_page_id, document, revision) values (?, ?, ?);",
    [DRAFT_ROW.data_page_id, DRAFT_ROW.document, DRAFT_ROW.revision],
  );
}

function _readDrafts(db: AvaSqliteDatabase): Array<typeof DRAFT_ROW> {
  return db
    .query<typeof DRAFT_ROW, []>(
      "select data_page_id, document, revision from data_pages__drafts order by data_page_id;",
    )
    .all();
}

describe("desktop page draft ownership", () => {
  let dir = "";
  let db: AvaSqliteDatabase;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ava-draft-owner-test-"));
    db = openLocationMirrorTestDb(dir);
    _createDraftsTable(db);
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("keeps local draft edits when the same account signs in again", async () => {
    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    const firstSnapshot = makeRest({ data_pages__drafts: [DRAFT_ROW] });
    await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
      db,
      rest: firstSnapshot.rest,
      accessToken: "token-a",
      accountId: "account-a",
      tables: SYNCABLE_TABLES,
    });
    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
    db.run(
      "update data_pages__drafts set document = ?, revision = 2 where data_page_id = ?;",
      ['{"title":"Local meals"}', DRAFT_ROW.data_page_id],
    );

    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    const nextSnapshot = makeRest({ data_pages__drafts: [DRAFT_ROW] });
    await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
      db,
      rest: nextSnapshot.rest,
      accessToken: "new-token-a",
      accountId: "account-a",
      tables: SYNCABLE_TABLES,
    });

    expect(_readDrafts(db)).toEqual([
      { ...DRAFT_ROW, document: '{"title":"Local meals"}', revision: 2 },
    ]);
    expect(nextSnapshot.calls).not.toContain("data_pages__drafts");
  });

  it("clears another account's drafts without deleting other local tables", () => {
    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    _insertDraft(db);
    const dataset = makeSampleDatasetA();
    db.run("insert into datasets (id, name) values (?, ?);", [
      dataset.id,
      dataset.name,
    ]);

    clearDraftsOfAnotherAccount({ db, accountId: "account-b" });

    expect(_readDrafts(db)).toEqual([]);
    expect(readDatasetRows(db)).toEqual([dataset]);
    _insertDraft(db);
    clearDraftsOfAnotherAccount({ db, accountId: "account-b" });
    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
  });

  it("leaves drafts and their owner unchanged when the account is unknown", () => {
    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    _insertDraft(db);

    clearDraftsOfAnotherAccount({ db, accountId: undefined });

    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
  });

  it("leaves unowned drafts alone when the account is unknown", () => {
    _insertDraft(db);

    clearDraftsOfAnotherAccount({ db, accountId: undefined });

    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
    expect(
      db
        .query<{ name: string }, []>(
          "select name from sqlite_master where name = '_data_page_drafts_owner';",
        )
        .all(),
    ).toEqual([]);
  });

  it("clears unowned drafts before a known account opens the app", () => {
    _insertDraft(db);

    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });

    expect(_readDrafts(db)).toEqual([]);
  });

  it("remembers the account even before the drafts table exists", () => {
    db.run("drop table data_pages__drafts;");
    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    _createDraftsTable(db);
    _insertDraft(db);

    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });

    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
  });

  it("rolls back draft deletion when recording the next owner fails", () => {
    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    _insertDraft(db);
    db.run(`
      create trigger fail_next_draft_owner before insert on _data_page_drafts_owner
      when new.account_id = 'account-b'
      begin
        select raise(abort, 'owner write failed');
      end;
    `);

    expect(() => {
      clearDraftsOfAnotherAccount({ db, accountId: "account-b" });
    }).toThrow("owner write failed");

    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
    clearDraftsOfAnotherAccount({ db, accountId: "account-a" });
    expect(_readDrafts(db)).toEqual([DRAFT_ROW]);
  });
});
