/** Draft transactions run on one real SQLite connection, like the IPC handler. */
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { CopyNeedsWebError } from "../CopyNeedsWebError";
import {
  createTestClient,
  DATA_PAGE_ID,
  DOCUMENT,
  PROFILE_ID,
  STORED,
  USER_ID,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import type { DataPageDraftClientDependencies } from "../DataPageDraftClient.types";
import type { SQLInputValue } from "node:sqlite";

describe("DataPageDraftClient on desktop SQLite", () => {
  let db: DatabaseSync;
  let harness: ReturnType<typeof createTestClient>;
  let transaction: ReturnType<typeof vi.fn<DataPageDraftClientDependencies["transaction"]>>;

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec(`
      create table user_profiles (id text primary key, workspace_id text, user_id text);
      create table data_pages (
        id text primary key, workspace_id text not null, owner_id text not null,
        owner_profile_id text not null, name text not null, config text not null default '{}',
        visibility text not null default 'draft', snapshot_transition_kind text,
        created_at text not null default current_timestamp, updated_at text not null default current_timestamp,
        is_public integer generated always as (visibility = 'public') virtual
      );
      create table data_pages__drafts (
        data_page_id text primary key references data_pages(id) on delete cascade,
        document text not null check (json_type(document) = 'object'), revision integer not null,
        original_config text, updated_at text not null, updated_by text
      );
    `);
    db.prepare("insert into user_profiles values (?, ?, ?)").run(PROFILE_ID, WORKSPACE_ID, USER_ID);
    db.prepare("insert into data_pages (id, workspace_id, owner_id, owner_profile_id, name, updated_at) values (?, ?, ?, ?, ?, ?)")
      .run(DATA_PAGE_ID, WORKSPACE_ID, USER_ID, PROFILE_ID, "Stored title", "2026-01-01");
    transaction = vi.fn(async ({ statements }) => {
      db.exec("begin");
      try {
        const results = statements.map(({ sql, params }) => {
          return { changes: Number(db.prepare(sql).run(...params as SQLInputValue[]).changes) };
        });
        db.exec("commit");
        return { results };
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    });
    harness = createTestClient({
      waitForPlatform: async () => "desktop",
      isDesktop: () => true,
      transaction,
      sqliteTransport: {
        query: async ({ sql, params }) => ({ rows: db.prepare(sql).all(...params as SQLInputValue[]) }),
        run: vi.fn(),
      },
    });
  });

  afterEach(() => db.close());

  it("reads stored JSON without renaming keys or removing nulls", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'today', null)").run(DATA_PAGE_ID, JSON.stringify(STORED));
    await expect(harness.client.getDraft({ dataPageId: DATA_PAGE_ID })).resolves.toEqual({
      dataPageId: DATA_PAGE_ID, document: STORED, revision: 1, updatedAt: "today", updatedBy: undefined,
    });
    await expect(harness.client.hasDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBe(true);
  });

  it("answers undefined and false when the draft is absent", async () => {
    await expect(harness.client.getDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBeUndefined();
    await expect(harness.client.hasDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBe(false);
  });

  it.each([0, 1])("leaves every field unchanged when stored revision is expected %i plus one", async (expectedRevision) => {
    db.prepare("insert into data_pages__drafts values (?, ?, ?, ?, 'original-time', ?)")
      .run(DATA_PAGE_ID, JSON.stringify(STORED), expectedRevision + 1, '{"content":[]}', USER_ID);
    const pageBefore = db.prepare("select * from data_pages").get();
    const draftBefore = db.prepare("select * from data_pages__drafts").get();
    await expect(harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision }))
      .resolves.toEqual({ status: "stale" });
    expect(db.prepare("select * from data_pages").get()).toEqual(pageBefore);
    expect(db.prepare("select * from data_pages__drafts").get()).toEqual(draftBefore);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it("saves the expected revision and follows the trimmed draft title", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, ?, 'original-time', ?)")
      .run(DATA_PAGE_ID, JSON.stringify(STORED), '{"content":[]}', USER_ID);
    await expect(harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: { ...DOCUMENT, header: { title: "  New title  " } }, expectedRevision: 1 }))
      .resolves.toEqual({ status: "saved", revision: 2 });
    expect(db.prepare("select name from data_pages").get()).toEqual({ name: "New title" });
    expect(db.prepare("select revision, original_config, updated_by from data_pages__drafts").get())
      .toEqual({ revision: 2, original_config: '{"content":[]}', updated_by: USER_ID });
  });

  it.each([
    { visibility: "public", transition: null, title: "New title" },
    { visibility: "draft", transition: "publishing", title: "New title" },
    { visibility: "draft", transition: null, title: "   " },
    { visibility: "draft", transition: null, title: "Stored title" },
  ])("does not change the page row for %j", async ({ visibility, transition, title }) => {
    db.prepare("update data_pages set visibility = ?, snapshot_transition_kind = ?").run(visibility, transition);
    const before = db.prepare("select * from data_pages").get();
    await harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: { ...DOCUMENT, header: { title } }, expectedRevision: 0 });
    expect(db.prepare("select * from data_pages").get()).toEqual(before);
  });

  it.each([['{}', null], ['{"content":[]}', '{"content":[]}'], ['"a legacy string"', '"a legacy string"']])
    ("preserves canonical original config %s on the first save", async (config, original) => {
      db.prepare("update data_pages set config = ?").run(config);
      await harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 0 });
      expect(db.prepare("select original_config from data_pages__drafts").get()).toEqual({ original_config: original });
      expect(db.prepare("select config from data_pages").get()).toEqual({ config });
    });

  it("creates the page and first draft together under the workspace profile", async () => {
    const id = await harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "  New page  ", document: DOCUMENT });
    expect(db.prepare("select owner_id, owner_profile_id, name, config, is_public from data_pages where id = ?").get(id))
      .toEqual({ owner_id: USER_ID, owner_profile_id: PROFILE_ID, name: "New page", config: "{}", is_public: 0 });
    expect(db.prepare("select document, revision from data_pages__drafts where data_page_id = ?").get(id))
      .toEqual({ document: JSON.stringify(DataPageDocument.toJson(DOCUMENT)), revision: 1 });
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it("rolls back the page when inserting its draft fails", async () => {
    db.exec("create trigger reject_draft before insert on data_pages__drafts begin select raise(abort, 'draft rejected'); end;");
    await expect(harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "New", document: DOCUMENT })).rejects.toThrow("draft rejected");
    expect(db.prepare("select count(*) as count from data_pages").get()).toEqual({ count: 1 });
  });

  it("does not create anything without the caller's workspace profile", async () => {
    db.exec("delete from user_profiles");
    await expect(harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "New", document: DOCUMENT })).rejects.toThrow();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("lists only summaries in the requested workspace", async () => {
    await harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 0 });
    const summaries = await harness.client.getDraftSummaries({ workspaceId: WORKSPACE_ID });
    expect(summaries).toEqual([{ dataPageId: DATA_PAGE_ID, title: "New title", revision: 1, updatedAt: expect.any(String) }]);
    db.prepare("update data_pages set workspace_id = 'another-workspace'").run();
    await expect(harness.client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).resolves.toEqual([]);
  });

  it("rejects a copy before changing anything", async () => {
    await expect(harness.client.createPageCopy({ sourceDataPageId: DATA_PAGE_ID, name: "Copy", document: DOCUMENT })).rejects.toBeInstanceOf(CopyNeedsWebError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("starts a local save while closing", async () => {
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 0 })).toBe(true);
    await vi.waitFor(() => expect(transaction).toHaveBeenCalledTimes(1));
    expect(db.prepare("select revision from data_pages__drafts").get()).toEqual({ revision: 1 });
  });
});
