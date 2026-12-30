/** Draft transactions run on one real SQLite connection, like the IPC handler. */
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { CopyNeedsWebError } from "../CopyNeedsWebError";
import {
  createTestClient,
  DATA_PAGE_ID,
  DOCUMENT,
  makeSession,
  PROFILE_ID,
  STORED,
  USER_ID,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import type { DataPageDraftClientDependencies } from "../DataPageDraftClient.types";
import type { SQLInputValue } from "node:sqlite";
import type { User } from "$/models/User/User";

describe("DataPageDraftClient on desktop SQLite", () => {
  let db: DatabaseSync;
  let harness: ReturnType<typeof createTestClient>;
  let transaction: ReturnType<typeof vi.fn<DataPageDraftClientDependencies["transaction"]>>;
  let query: ReturnType<typeof vi.fn<DataPageDraftClientDependencies["sqliteTransport"]["query"]>>;
  let handoffTransaction: ReturnType<typeof vi.fn<DataPageDraftClientDependencies["handoffTransaction"]>>;
  let getCurrentSession: ReturnType<typeof vi.fn<DataPageDraftClientDependencies["getCurrentSession"]>>;
  let waitForPlatform: ReturnType<typeof vi.fn<DataPageDraftClientDependencies["waitForPlatform"]>>;
  let sessionUserId: string;

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec(`
      create table user_profiles (id text primary key, workspace_id text, user_id text);
      create table _data_page_drafts_owner (singleton integer primary key check (singleton = 1), account_id text not null);
      create table _data_pages_local (data_page_id text primary key, account_id text not null);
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
    sessionUserId = USER_ID;
    db.prepare("insert into _data_page_drafts_owner values (1, ?)").run(USER_ID);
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
    query = vi.fn(async ({ sql, params }) => ({ rows: db.prepare(sql).all(...params as SQLInputValue[]) }));
    handoffTransaction = vi.fn((request) => {
      void transaction(request).catch(() => {});
      return true;
    });
    getCurrentSession = vi.fn(async () => {
      const session = makeSession();
      return { ...session, user: { ...session.user, id: sessionUserId } };
    });
    waitForPlatform = vi.fn(async () => "desktop");
    harness = createTestClient({
      waitForPlatform,
      isDesktop: () => true,
      transaction,
      handoffTransaction,
      getCurrentSession,
      sqliteTransport: {
        query,
        run: vi.fn(),
      },
    });
  });

  afterEach(() => db.close());

  it("refuses an old editor's save first invoked after B loads the same SQLite page", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
    const session = makeSession();
    harness.authChanged("SIGNED_IN", { ...session, user: { ...session.user, id: sessionUserId } });
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const before = db.prepare("select * from data_pages__drafts").all();
    const save = { dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1, expectedAccountId: USER_ID as User.Id };
    await expect(harness.client.saveDraft(save)).rejects.toThrow("account");
    expect(harness.client.saveDraftWhileClosing(save)).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
    expect(handoffTransaction).not.toHaveBeenCalled();
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(before);
  });

  it("saves and hands off edits that name the current SQLite account", async () => {
    const save = { dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 0, expectedAccountId: USER_ID as User.Id };
    await expect(harness.client.saveDraft(save)).resolves.toEqual({ status: "saved", revision: 1 });
    expect(harness.client.saveDraftWhileClosing({ ...save, expectedRevision: 1 })).toBe(true);
    expect(db.prepare("select revision, updated_by from data_pages__drafts").get()).toEqual({ revision: 2, updated_by: USER_ID });
  });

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
    expect(db.prepare("select data_page_id, account_id from _data_pages_local").all())
      .toEqual([{ data_page_id: id, account_id: USER_ID }]);
  });

  it("does not mistake an owned mirrored page for one created locally", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await expect(harness.client.isCreatedLocally({ dataPageId: DATA_PAGE_ID, expectedAccountId: USER_ID as User.Id })).resolves.toBe(false);
  });

  it("does not authorize a local creation record belonging to another account", async () => {
    const id = await harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "A page", document: DOCUMENT });
    await expect(harness.client.isCreatedLocally({ dataPageId: id, expectedAccountId: USER_ID as User.Id })).resolves.toBe(true);
    sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
    const session = makeSession();
    harness.authChanged("SIGNED_IN", { ...session, user: { ...session.user, id: sessionUserId } });
    await expect(harness.client.isCreatedLocally({ dataPageId: id, expectedAccountId: sessionUserId as User.Id })).resolves.toBe(false);
    await expect(harness.client.isCreatedLocally({ dataPageId: id, expectedAccountId: USER_ID as User.Id })).rejects.toThrow("account");
    expect(db.prepare("select document from data_pages__drafts where data_page_id = ?").get(id))
      .toEqual({ document: JSON.stringify(DataPageDocument.toJson(DOCUMENT)) });
  });

  it("rolls back the page when inserting its draft fails", async () => {
    db.exec("create trigger reject_draft before insert on data_pages__drafts begin select raise(abort, 'draft rejected'); end;");
    await expect(harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "New", document: DOCUMENT })).rejects.toThrow("draft rejected");
    expect(db.prepare("select count(*) as count from data_pages").get()).toEqual({ count: 1 });
  });

  it("rolls back both page rows when the local creation record cannot be written", async () => {
    db.exec("create trigger reject_local_page before insert on _data_pages_local begin select raise(abort, 'local record rejected'); end;");
    await expect(harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "New", document: DOCUMENT })).rejects.toThrow("local record rejected");
    expect(db.prepare("select count(*) as count from data_pages").get()).toEqual({ count: 1 });
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual([]);
    expect(db.prepare("select * from _data_pages_local").all()).toEqual([]);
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

  it("hands a closing save to IPC synchronously after loading the page", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 })).toBe(true);
    expect(handoffTransaction).toHaveBeenCalledTimes(1);
    expect(db.prepare("select revision from data_pages__drafts").get()).toEqual({ revision: 2 });
  });

  it("does not claim a closing save was handed off without a known page account", () => {
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 0 })).toBe(false);
    expect(handoffTransaction).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("returns false when the native bridge does not enqueue a closing save", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    handoffTransaction.mockReturnValueOnce(false);
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 })).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each(
    ["save", "create", "draft", "presence", "local-creation", "summaries"].flatMap((operation) => [
      { operation, firstRequest: true },
      { operation, firstRequest: false },
    ]),
  )("rejects A's $operation when B signs in during session lookup (first request: $firstRequest)", async ({ operation, firstRequest }) => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    if (!firstRequest) {
      await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    }
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getCurrentSession>>>();
    getCurrentSession.mockClear();
    getCurrentSession.mockReturnValueOnce(pending.promise);
    query.mockClear();
    const result = operation === "save" ? harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 })
      : operation === "create" ? harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "A page", document: DOCUMENT })
      : operation === "draft" ? harness.client.getDraft({ dataPageId: DATA_PAGE_ID })
      : operation === "presence" ? harness.client.hasDraft({ dataPageId: DATA_PAGE_ID })
      : operation === "local-creation" ? harness.client.isCreatedLocally({ dataPageId: DATA_PAGE_ID, expectedAccountId: USER_ID as User.Id })
      : harness.client.getDraftSummaries({ workspaceId: WORKSPACE_ID });
    const rejected = expect(result).rejects.toThrow("account");
    await vi.waitFor(() => expect(getCurrentSession).toHaveBeenCalledOnce());
    sessionUserId = "account-b";
    const documentB = { header: { title: "B private draft" } };
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
    db.prepare("update data_pages__drafts set document = ?, updated_by = ?").run(JSON.stringify(documentB), sessionUserId);
    db.prepare("insert into user_profiles values ('b-profile', ?, ?)").run(WORKSPACE_ID, sessionUserId);
    const session = makeSession();
    const sessionB = { ...session, user: { ...session.user, id: sessionUserId } };
    harness.authChanged("SIGNED_IN", sessionB);
    const pagesBefore = db.prepare("select * from data_pages").all();
    const draftsBefore = db.prepare("select * from data_pages__drafts").all();
    pending.resolve(sessionB);
    await rejected;
    expect(query).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
    expect(db.prepare("select * from data_pages").all()).toEqual(pagesBefore);
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(draftsBefore);
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 })).toBe(false);
    await expect(harness.client.getDraft({ dataPageId: DATA_PAGE_ID })).resolves.toMatchObject({
      document: documentB,
      updatedBy: sessionUserId,
    });
  });

  it.each([true, false])("rejects A's save when B signs in during platform readiness (first request: %s)", async (firstRequest) => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    if (!firstRequest) {
      await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    }
    const ready = Promise.withResolvers<"desktop">();
    waitForPlatform.mockReturnValueOnce(ready.promise);
    const save = { dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 };
    const saving = harness.client.saveDraft(save);
    const rejected = expect(saving).rejects.toThrow("account");
    sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
    db.prepare("update data_pages__drafts set document = ?, updated_by = ?")
      .run(JSON.stringify({ header: { title: "B private draft" } }), sessionUserId);
    const draftBefore = db.prepare("select * from data_pages__drafts").get();
    const pageBefore = db.prepare("select * from data_pages").get();
    const session = makeSession();
    harness.authChanged("SIGNED_IN", { ...session, user: { ...session.user, id: sessionUserId } });
    ready.resolve("desktop");
    await rejected;
    expect(transaction).not.toHaveBeenCalled();
    expect(db.prepare("select * from data_pages__drafts").get()).toEqual(draftBefore);
    expect(db.prepare("select * from data_pages").get()).toEqual(pageBefore);
    expect(harness.client.saveDraftWhileClosing(save)).toBe(false);
    await expect(harness.client.saveDraft(save)).resolves.toEqual({ status: "saved", revision: 2 });
    expect(db.prepare("select updated_by from data_pages__drafts").get()).toEqual({ updated_by: sessionUserId });
  });

  it.each([
    { marker: false, bridge: false },
    { marker: false, bridge: true },
    { marker: true, bridge: false },
  ])("refuses an unbound save during desktop startup (marker: $marker, bridge: $bridge)", async ({ marker, bridge }) => {
    const ready = Promise.withResolvers<"desktop">();
    waitForPlatform.mockReturnValueOnce(ready.promise);
    const isDesktop = vi.fn(() => marker);
    const isDesktopAuthReady = vi.fn(() => bridge);
    const getDbClient = vi.fn<DataPageDraftClientDependencies["getDbClient"]>();
    const onAuthStateChange = vi.fn<DataPageDraftClientDependencies["onAuthStateChange"]>();
    const { client } = createTestClient({
      waitForPlatform,
      isDesktop,
      isElectrobunPage: () => true,
      isDesktopAuthReady,
      getDbClient,
      onAuthStateChange,
      getCurrentSession,
      transaction,
    });
    const save = { dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 0 };
    const saving = client.saveDraft(save);
    const rejected = expect(saving).rejects.toThrow("account");
    expect(waitForPlatform).toHaveBeenCalledOnce();
    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(onAuthStateChange).not.toHaveBeenCalled();
    sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
    isDesktop.mockReturnValue(true);
    isDesktopAuthReady.mockReturnValue(true);
    ready.resolve("desktop");
    await rejected;
    expect(getDbClient).not.toHaveBeenCalled();
    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
    await expect(client.saveDraft(save)).resolves.toEqual({ status: "saved", revision: 1 });
    expect(db.prepare("select updated_by from data_pages__drafts").get()).toEqual({ updated_by: sessionUserId });
  });

  it("allows B's new read and save without reviving A's pending operation", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getCurrentSession>>>();
    getCurrentSession.mockClear();
    getCurrentSession.mockReturnValueOnce(pending.promise);
    const savingA = harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 });
    const rejected = expect(savingA).rejects.toThrow("account");
    await vi.waitFor(() => expect(getCurrentSession).toHaveBeenCalledOnce());
    sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
    const documentB = { ...DOCUMENT, header: { title: "B's new title" } };
    db.prepare("update data_pages__drafts set document = ?, updated_by = ?").run(JSON.stringify(documentB), sessionUserId);
    const session = makeSession();
    harness.authChanged("SIGNED_IN", { ...session, user: { ...session.user, id: sessionUserId } });
    await expect(harness.client.getDraft({ dataPageId: DATA_PAGE_ID })).resolves.toMatchObject({ document: documentB });
    pending.resolve(makeSession());
    await rejected;
    expect(transaction).not.toHaveBeenCalled();
    handoffTransaction.mockReturnValueOnce(true);
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: documentB, expectedRevision: 1 })).toBe(true);
    await expect(harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: documentB, expectedRevision: 1 })).resolves.toEqual({ status: "saved", revision: 2 });
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: documentB, expectedRevision: 2 })).toBe(true);
    expect(db.prepare("select revision, updated_by from data_pages__drafts").get()).toEqual({ revision: 3, updated_by: sessionUserId });
  });

  it("rejects a different resolved account even without an auth notification", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
    await expect(harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 })).rejects.toThrow("account");
    expect(transaction).not.toHaveBeenCalled();
    await expect(harness.client.getDraft({ dataPageId: DATA_PAGE_ID })).resolves.toMatchObject({ revision: 1 });
  });

  it("rejects an old save after sign-out and sign-in by the same account", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getCurrentSession>>>();
    getCurrentSession.mockClear();
    getCurrentSession.mockReturnValueOnce(pending.promise);
    const saving = harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 });
    const rejected = expect(saving).rejects.toThrow("account");
    await vi.waitFor(() => expect(getCurrentSession).toHaveBeenCalledOnce());
    harness.authChanged("SIGNED_OUT", null);
    harness.authChanged("SIGNED_IN", makeSession());
    pending.resolve(makeSession());
    await rejected;
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([true, false])("preserves a pending save when the same account refreshes its session (first request: %s)", async (firstRequest) => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    if (!firstRequest) {
      await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    }
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getCurrentSession>>>();
    getCurrentSession.mockClear();
    getCurrentSession.mockReturnValueOnce(pending.promise);
    const saving = harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 });
    await vi.waitFor(() => expect(getCurrentSession).toHaveBeenCalledOnce());
    harness.authChanged("TOKEN_REFRESHED", makeSession("new-token"));
    pending.resolve(makeSession("new-token"));
    await expect(saving).resolves.toEqual({ status: "saved", revision: 2 });
    expect(db.prepare("select updated_by from data_pages__drafts").get()).toEqual({ updated_by: USER_ID });
  });

  it.each([2, 3])("rejects a loaded draft when the account changes %i continuations after session validation", async (continuations) => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const switchAccount = () => {
      sessionUserId = "account-b";
      db.prepare("update _data_page_drafts_owner set account_id = ?").run(sessionUserId);
      const session = makeSession();
      harness.authChanged("SIGNED_IN", { ...session, user: { ...session.user, id: sessionUserId } });
    };
    const afterContinuation = (remaining: number) => {
      queueMicrotask(() => {
        if (remaining === 1) {
          switchAccount();
        } else {
          afterContinuation(remaining - 1);
        }
      });
    };
    getCurrentSession.mockResolvedValueOnce(makeSession()).mockImplementationOnce(async () => {
      afterContinuation(continuations);
      return makeSession();
    });
    await expect(harness.client.getDraft({ dataPageId: DATA_PAGE_ID })).rejects.toThrow("account");
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 })).toBe(false);
  });

  it.each([0, 1])("refuses a queued account A save at revision %i after the mirror belongs to B", async (expectedRevision) => {
    const execute = transaction.getMockImplementation()!;
    const gate = Promise.withResolvers<void>();
    transaction.mockImplementationOnce(async (request) => {
      await gate.promise;
      return execute(request);
    });
    const saving = harness.client.saveDraft({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision });
    const rejected = expect(saving).rejects.toThrow("account");
    await vi.waitFor(() => expect(transaction).toHaveBeenCalled());
    db.prepare("update _data_page_drafts_owner set account_id = 'account-b'").run();
    sessionUserId = "account-b";
    if (expectedRevision === 1) {
      db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'b-time', 'account-b')").run(DATA_PAGE_ID, JSON.stringify({ header: { title: "B private draft" } }));
    }
    const pageBefore = db.prepare("select * from data_pages").all();
    const draftsBefore = db.prepare("select * from data_pages__drafts").all();
    gate.resolve();
    await rejected;
    expect(db.prepare("select * from data_pages").all()).toEqual(pageBefore);
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(draftsBefore);
  });

  it("does not create either row when ownership changes before the queued creation executes", async () => {
    const execute = transaction.getMockImplementation()!;
    const gate = Promise.withResolvers<void>();
    transaction.mockImplementationOnce(async (request) => {
      await gate.promise;
      return execute(request);
    });
    const creating = harness.client.createPage({ workspaceId: WORKSPACE_ID, name: "A page", document: DOCUMENT });
    const rejected = expect(creating).rejects.toThrow("account");
    await vi.waitFor(() => expect(transaction).toHaveBeenCalled());
    db.prepare("update _data_page_drafts_owner set account_id = 'account-b'").run();
    sessionUserId = "account-b";
    const pageBefore = db.prepare("select * from data_pages").all();
    gate.resolve();
    await rejected;
    expect(db.prepare("select * from data_pages").all()).toEqual(pageBefore);
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual([]);
  });

  it.each(["draft", "presence", "local-creation", "summaries"])("does not return B's %s to a read queued by A", async (kind) => {
    const execute = query.getMockImplementation()!;
    const gate = Promise.withResolvers<void>();
    query.mockImplementationOnce(async (request) => {
      await gate.promise;
      return execute(request);
    });
    const reading = kind === "draft" ? harness.client.getDraft({ dataPageId: DATA_PAGE_ID })
      : kind === "presence" ? harness.client.hasDraft({ dataPageId: DATA_PAGE_ID })
      : kind === "local-creation" ? harness.client.isCreatedLocally({ dataPageId: DATA_PAGE_ID, expectedAccountId: USER_ID as User.Id })
      : harness.client.getDraftSummaries({ workspaceId: WORKSPACE_ID });
    const rejected = expect(reading).rejects.toThrow("account");
    await vi.waitFor(() => expect(query).toHaveBeenCalled());
    db.prepare("update _data_page_drafts_owner set account_id = 'account-b'").run();
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'b-time', 'account-b')").run(DATA_PAGE_ID, JSON.stringify({ header: { title: "B private draft" } }));
    sessionUserId = "account-b";
    gate.resolve();
    await rejected;
    expect(harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 })).toBe(false);
  });

  it("does not deliver A's read response after the current session switches to B", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    const execute = query.getMockImplementation()!;
    const gate = Promise.withResolvers<void>();
    query.mockImplementationOnce(async (request) => {
      const result = await execute(request);
      await gate.promise;
      return result;
    });
    const reading = harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const rejected = expect(reading).rejects.toThrow("account");
    await vi.waitFor(() => expect(query).toHaveBeenCalled());
    db.prepare("update _data_page_drafts_owner set account_id = 'account-b'").run();
    sessionUserId = "account-b";
    gate.resolve();
    await rejected;
    expect(handoffTransaction).not.toHaveBeenCalled();
  });

  it("cannot overwrite B's draft with a closing save associated with A", async () => {
    db.prepare("insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)").run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    db.prepare("update _data_page_drafts_owner set account_id = 'account-b'").run();
    db.prepare("update data_pages__drafts set document = ?, updated_by = 'account-b'").run(JSON.stringify({ header: { title: "B private draft" } }));
    sessionUserId = "account-b";
    const before = db.prepare("select * from data_pages__drafts").all();
    harness.client.saveDraftWhileClosing({ dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 1 });
    await vi.waitFor(() => expect(transaction).toHaveBeenCalled());
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(before);
  });
});
