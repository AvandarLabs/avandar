/** Web draft reads keep stored JSON intact and writes compare revisions. */
import { describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createTestClient,
  DATA_PAGE_ID,
  DOCUMENT,
  makeSession,
  STORED,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import type { Session } from "@supabase/supabase-js";

const SAVE = { dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 3 };

describe("DataPageDraftClient on the web", () => {
  it("returns the stored document without changing a key or null", async () => {
    const { client, response, queryOps } = createTestClient();
    response.data = { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null };
    await expect(client.getDraft({ dataPageId: DATA_PAGE_ID })).resolves.toEqual({
      dataPageId: DATA_PAGE_ID, document: STORED, revision: 3, updatedAt: "today", updatedBy: undefined,
    });
    expect(queryOps).toEqual([
      ["from", "data_pages__drafts"],
      ["select", "data_page_id, document, revision, updated_at, updated_by"],
      ["eq", "data_page_id", DATA_PAGE_ID],
      ["maybeSingle"],
    ]);
  });

  it("answers undefined when no row comes back", async () => {
    await expect(createTestClient().client.getDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBeUndefined();
  });

  it("rejects a failed read so offline is not taken for no draft", async () => {
    const { client, response } = createTestClient();
    response.error = new Error("Network unavailable");
    await expect(client.getDraft({ dataPageId: DATA_PAGE_ID })).rejects.toBe(response.error);
  });

  it("checks draft presence without requesting its document", async () => {
    const { client, response, queryOps } = createTestClient();
    response.data = { data_page_id: DATA_PAGE_ID };
    await expect(client.hasDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBe(true);
    expect(queryOps).toContainEqual(["select", "data_page_id"]);
    response.data = null;
    await expect(client.hasDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBe(false);
  });

  it("gives workspace-filtered titles and dates without requesting documents", async () => {
    const { client, response, queryOps } = createTestClient();
    response.data = [{ data_page_id: DATA_PAGE_ID, title: "Title", revision: 2, updated_at: "today", data_pages: { workspace_id: WORKSPACE_ID } }];
    await expect(client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).resolves.toEqual([
      { dataPageId: DATA_PAGE_ID, title: "Title", revision: 2, updatedAt: "today" },
    ]);
    expect(queryOps).toContainEqual(["select", "data_page_id, revision, updated_at, title:document->header->>title, data_pages!inner(workspace_id)"]);
    expect(queryOps).toContainEqual(["eq", "data_pages.workspace_id", WORKSPACE_ID]);
  });

  it("sends save arguments by name and returns the database revision", async () => {
    const { client, response, rpc } = createTestClient();
    response.data = 4;
    await expect(client.saveDraft(SAVE)).resolves.toEqual({ status: "saved", revision: 4 });
    expect(rpc).toHaveBeenCalledWith("rpc_data_pages__save_draft", {
      p_data_page_id: DATA_PAGE_ID, p_expected_revision: 3, p_document: DataPageDocument.toJson(DOCUMENT),
    });
  });

  it("says stale when the database refuses the revision", async () => {
    const { client, response } = createTestClient();
    response.error = { code: "23514", hint: "stale_draft", message: "", details: null };
    await expect(client.saveDraft(SAVE)).resolves.toEqual({ status: "stale" });
  });

  it("rejects other database errors", async () => {
    const { client, response } = createTestClient();
    response.error = { code: "42501", hint: "data_page_not_editable", message: "", details: null };
    await expect(client.saveDraft(SAVE)).rejects.toBe(response.error);
  });

  it("creates a page with one named database call", async () => {
    const { client, response, rpc } = createTestClient();
    response.data = DATA_PAGE_ID;
    await expect(client.createPage({ workspaceId: WORKSPACE_ID, name: "New", document: DOCUMENT })).resolves.toBe(DATA_PAGE_ID);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_data_pages__create", {
      p_workspace_id: WORKSPACE_ID, p_name: "New", p_document: DataPageDocument.toJson(DOCUMENT),
    });
  });

  it.each([DOCUMENT, undefined])("copies a page atomically with document %j", async (document) => {
    const { client, response, rpc } = createTestClient();
    response.data = DATA_PAGE_ID;
    await expect(client.createPageCopy({ sourceDataPageId: DATA_PAGE_ID, name: "Copy", document })).resolves.toBe(DATA_PAGE_ID);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_data_pages__create_copy", {
      p_source_data_page_id: DATA_PAGE_ID, p_name: "Copy", p_document: document ? DataPageDocument.toJson(document) : null,
    });
  });

  it("does not use a transport before the platform is ready", async () => {
    const ready = Promise.withResolvers<"web">();
    const { client, queryOps } = createTestClient({ waitForPlatform: () => ready.promise });
    const result = client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(queryOps).toEqual([]);
    ready.resolve("web");
    await result;
    expect(queryOps.length).toBeGreaterThan(0);
  });

  it("hands a closing save to fetch with keepalive and named arguments", async () => {
    const { client, fetch } = createTestClient();
    await client.saveDraft(SAVE);
    expect(client.saveDraftWhileClosing(SAVE)).toBe(true);
    expect(fetch).toHaveBeenCalledWith("https://example.test/rest/v1/rpc/rpc_data_pages__save_draft", {
      method: "POST", keepalive: true,
      body: JSON.stringify({ p_data_page_id: DATA_PAGE_ID, p_expected_revision: 3, p_document: DataPageDocument.toJson(DOCUMENT) }),
      headers: { apikey: "test-api-key", authorization: "Bearer test-token", "content-type": "application/json" },
    });
  });

  it("does not send more than 60,000 encoded bytes while closing", async () => {
    const { client, fetch } = createTestClient();
    await client.saveDraft(SAVE);
    expect(client.saveDraftWhileClosing({ ...SAVE, document: { ...DOCUMENT, header: { title: "é".repeat(30_000) } } })).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not send while closing before a session is known", () => {
    const { client, fetch } = createTestClient();
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refreshes the closing token for the same account and clears it on sign-out", async () => {
    const { client, fetch, authChanged } = createTestClient();
    await client.saveDraft(SAVE);
    authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
    expect(client.saveDraftWhileClosing(SAVE)).toBe(true);
    expect(fetch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({
      headers: expect.objectContaining({ authorization: "Bearer refreshed-token" }),
    }));
    authChanged("SIGNED_OUT", null);
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not submit the old page under a different account after a session change", async () => {
    const { client, fetch, authChanged } = createTestClient();
    await client.saveDraft(SAVE);
    authChanged("SIGNED_IN", createPartialDoubleForTest<Session>({ access_token: "other-token", user: { id: "other-user" } }));
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not restore an unload token from a session read completed after sign-out", async () => {
    const { client, getSession, authChanged, fetch } = createTestClient();
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    await vi.waitFor(() => expect(getSession).toHaveBeenCalled());
    authChanged("SIGNED_OUT", null);
    pending.resolve({ data: { session: makeSession() }, error: null });
    await saving;
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
