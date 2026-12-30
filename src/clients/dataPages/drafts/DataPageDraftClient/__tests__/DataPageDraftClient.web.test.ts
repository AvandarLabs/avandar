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
  USER_ID,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import type { Session } from "@supabase/supabase-js";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

const SAVE = { dataPageId: DATA_PAGE_ID, document: DOCUMENT, expectedRevision: 3 };

function makeSummaryRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    data_page_id: `34000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    title: `Page ${index + 1}`, revision: index + 1, updated_at: "today",
    data_pages: { workspace_id: WORKSPACE_ID },
  }));
}

describe("DataPageDraftClient on the web", () => {
  it("refuses an old editor's save first invoked after another account loads the same page", async () => {
    const { client, response, getSession, authChanged, rpc, fetch } = createTestClient();
    response.data = { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null };
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    const nextSession = createPartialDoubleForTest<Session>({ access_token: "b-token", user: { id: "account-b" } });
    authChanged("SIGNED_IN", nextSession);
    getSession.mockResolvedValue({ data: { session: nextSession }, error: null });
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    const oldSave = { ...SAVE, expectedAccountId: USER_ID as User.Id };
    await expect(client.saveDraft(oldSave)).rejects.toThrow("account");
    expect(client.saveDraftWhileClosing(oldSave)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("accepts the originating account for normal and closing saves after token refresh", async () => {
    const { client, response, authChanged, fetch } = createTestClient();
    response.data = 4;
    const save = { ...SAVE, expectedAccountId: USER_ID as User.Id };
    await expect(client.saveDraft(save)).resolves.toEqual({ status: "saved", revision: 4 });
    authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
    expect(client.saveDraftWhileClosing(save)).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("refuses a held copy from another account before calling the copy RPC", async () => {
    const { client, response, getSession, authChanged, rpc } = createTestClient();
    await client.hasDraft({ dataPageId: DATA_PAGE_ID });
    const nextSession = createPartialDoubleForTest<Session>({ access_token: "b-token", user: { id: "account-b" } });
    authChanged("SIGNED_IN", nextSession);
    getSession.mockResolvedValue({ data: { session: nextSession }, error: null });
    response.data = DATA_PAGE_ID;
    const copy = { sourceDataPageId: DATA_PAGE_ID, name: "Copy", document: DOCUMENT, expectedAccountId: USER_ID as User.Id };
    await expect(client.createPageCopy(copy)).rejects.toThrow("account");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("accepts the originating account for a held copy after token refresh", async () => {
    const { client, response, getSession, authChanged, requestHeaders } = createTestClient();
    await client.hasDraft({ dataPageId: DATA_PAGE_ID });
    const session = makeSession("refreshed-token");
    authChanged("TOKEN_REFRESHED", session);
    getSession.mockResolvedValue({ data: { session }, error: null });
    response.data = DATA_PAGE_ID;
    const copy = { sourceDataPageId: DATA_PAGE_ID, name: "Copy", document: DOCUMENT, expectedAccountId: USER_ID as User.Id };
    await expect(client.createPageCopy(copy)).resolves.toBe(DATA_PAGE_ID);
    expect(requestHeaders.at(-1)).toEqual(["Authorization", "Bearer refreshed-token"]);
  });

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

  it("reads every summary beyond the server row cap with one pinned account and token", async () => {
    const { client, completeRequest, queryOps, requestHeaders, getSession, authChanged } = createTestClient();
    const rows = makeSummaryRows(1_001);
    completeRequest.mockImplementationOnce(async () => {
      authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
      return { data: rows.slice(0, 1_000), error: null };
    }).mockResolvedValueOnce({ data: rows.slice(1_000), error: null });
    await expect(client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).resolves.toEqual(rows.map((row) => ({
      dataPageId: row.data_page_id, title: row.title, revision: row.revision, updatedAt: row.updated_at,
    })));
    expect(completeRequest).toHaveBeenCalledTimes(2);
    expect(getSession).toHaveBeenCalledOnce();
    expect(queryOps.filter(([method]) => method === "order")).toEqual([
      ["order", "data_page_id", { ascending: true }], ["order", "data_page_id", { ascending: true }],
    ]);
    expect(queryOps.filter(([method]) => method === "limit")).toEqual([["limit", 1_000], ["limit", 1_000]]);
    expect(queryOps).toContainEqual(["gt", "data_page_id", rows[999]?.data_page_id]);
    expect(requestHeaders).toEqual([["Authorization", "Bearer test-token"], ["Authorization", "Bearer test-token"]]);
  });

  it("reads an empty final page when the summary count equals the page limit", async () => {
    const { client, completeRequest } = createTestClient();
    completeRequest.mockResolvedValueOnce({ data: makeSummaryRows(1_000), error: null })
      .mockResolvedValueOnce({ data: [], error: null });
    expect(await client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).toHaveLength(1_000);
    expect(completeRequest).toHaveBeenCalledTimes(2);
  });

  it.each(["Network unavailable", "Access denied"])("rejects all summaries when a later page fails with %s", async (message) => {
    const { client, completeRequest } = createTestClient();
    const error = new Error(message);
    completeRequest.mockResolvedValueOnce({ data: makeSummaryRows(1_000), error: null })
      .mockRejectedValueOnce(error);
    await expect(client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).rejects.toBe(error);
    expect(completeRequest).toHaveBeenCalledTimes(2);
  });

  it("does not request another summary page after the account changes", async () => {
    const { client, completeRequest, authChanged } = createTestClient();
    completeRequest.mockImplementationOnce(async () => {
      authChanged("SIGNED_IN", createPartialDoubleForTest<Session>({ access_token: "b-token", user: { id: "account-b" } }));
      return { data: makeSummaryRows(1_000), error: null };
    });
    await expect(client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).rejects.toThrow("account");
    expect(completeRequest).toHaveBeenCalledOnce();
  });

  it("does not return accumulated summaries when the account changes during a later page", async () => {
    const { client, completeRequest, authChanged } = createTestClient();
    completeRequest.mockResolvedValueOnce({ data: makeSummaryRows(1_000), error: null })
      .mockImplementationOnce(async () => {
        authChanged("SIGNED_OUT", null);
        return { data: [], error: null };
      });
    await expect(client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).rejects.toThrow("account");
    expect(completeRequest).toHaveBeenCalledTimes(2);
  });

  it("rejects summary pages whose cursor does not advance", async () => {
    const { client, completeRequest } = createTestClient();
    completeRequest.mockResolvedValue({ data: makeSummaryRows(1_000), error: null });
    await expect(client.getDraftSummaries({ workspaceId: WORKSPACE_ID })).rejects.toThrow("cursor");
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

  it.each([true, false])("rejects A's save when B signs in during platform readiness (first request: %s)", async (firstRequest) => {
    const { client, response, waitForPlatform, getSession, authChanged, rpc, requestHeaders } = createTestClient();
    if (!firstRequest) {
      response.data = { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null };
      await client.getDraft({ dataPageId: DATA_PAGE_ID });
    }
    const ready = Promise.withResolvers<"web">();
    waitForPlatform.mockReturnValueOnce(ready.promise);
    const saving = client.saveDraft(SAVE);
    const rejected = expect(saving).rejects.toThrow("account");
    const sessionB = createPartialDoubleForTest<Session>({ access_token: "b-token", user: { id: "account-b" } });
    authChanged("SIGNED_IN", sessionB);
    getSession.mockResolvedValue({ data: { session: sessionB }, error: null });
    ready.resolve("web");
    await rejected;
    expect(rpc).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    response.data = 4;
    await expect(client.saveDraft(SAVE)).resolves.toEqual({ status: "saved", revision: 4 });
    expect(requestHeaders.at(-1)).toEqual(["Authorization", "Bearer b-token"]);
  });

  it("accepts the initial web session and its same-account refresh during platform readiness", async () => {
    const { client, response, waitForPlatform, authChanged, requestHeaders, getSession } = createTestClient();
    const ready = Promise.withResolvers<"web">();
    waitForPlatform.mockReturnValueOnce(ready.promise);
    response.data = 4;
    const saving = client.saveDraft(SAVE);
    authChanged("INITIAL_SESSION", makeSession());
    authChanged("SIGNED_IN", makeSession());
    const refreshed = makeSession("refreshed-token");
    authChanged("TOKEN_REFRESHED", refreshed);
    getSession.mockResolvedValue({ data: { session: refreshed }, error: null });
    ready.resolve("web");
    await expect(saving).resolves.toEqual({ status: "saved", revision: 4 });
    expect(requestHeaders).toEqual([["Authorization", "Bearer refreshed-token"]]);
  });

  it("keeps an offline tab open when its closing save cannot be sent", async () => {
    const { client, fetch } = createTestClient();
    await client.saveDraft(SAVE);
    vi.stubGlobal("navigator", { onLine: false });
    try {
      expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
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

  it("hands off the first edit after loading a draft without a normal save", async () => {
    const { client, response, fetch, rpc, requestHeaders } = createTestClient();
    response.data = { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null };
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(client.saveDraftWhileClosing(SAVE)).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    expect(rpc).not.toHaveBeenCalled();
    expect(requestHeaders).toEqual([["Authorization", "Bearer test-token"]]);
  });

  it("hands off the first edit after creating a page without a normal save", async () => {
    const { client, response, fetch, rpc, requestHeaders } = createTestClient();
    response.data = DATA_PAGE_ID;
    const dataPageId = await client.createPage({ workspaceId: WORKSPACE_ID, name: "New", document: DOCUMENT });
    expect(client.saveDraftWhileClosing({ ...SAVE, dataPageId, expectedRevision: 1 })).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledOnce();
    expect(requestHeaders).toEqual([["Authorization", "Bearer test-token"]]);
  });

  it("hands off the first edit to a new copy without associating its source page", async () => {
    const { client, response, fetch } = createTestClient();
    const copyId = "34000000-0000-4000-8000-000000000005" as DataPage.Id;
    response.data = copyId;
    await client.createPageCopy({ sourceDataPageId: DATA_PAGE_ID, name: "Copy", document: DOCUMENT });
    expect(client.saveDraftWhileClosing({ ...SAVE, dataPageId: copyId, expectedRevision: 1 })).toBe(true);
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not associate a page when loading returns no draft", async () => {
    const { client, fetch } = createTestClient();
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["conversion", "serialization"])("returns false when document %s throws before a closing save", async (failure) => {
    const { client, fetch } = createTestClient();
    await client.saveDraft(SAVE);
    const document = failure === "conversion" ? {
      ...DOCUMENT,
      get blocks(): DataPageDocument.T["blocks"] {
        throw new Error("Cannot convert document blocks");
      },
    } : {
      ...DOCUMENT,
      header: {
        get title(): string {
          throw new Error("Cannot serialize document title");
        },
      },
    };
    expect(client.saveDraftWhileClosing({ ...SAVE, document })).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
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

  it("does not hand off a loaded page after the account switches", async () => {
    const { client, response, fetch, authChanged } = createTestClient();
    response.data = { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null };
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    authChanged("SIGNED_IN", createPartialDoubleForTest<Session>({ access_token: "other-token", user: { id: "other-user" } }));
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["load", "create", "copy"])("does not restore a page association when %s completes after an account switch", async (operation) => {
    const { client, completeRequest, authChanged, fetch } = createTestClient();
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof completeRequest>>>();
    completeRequest.mockReturnValueOnce(pending.promise);
    const request = operation === "load" ? client.getDraft({ dataPageId: DATA_PAGE_ID })
      : operation === "create" ? client.createPage({ workspaceId: WORKSPACE_ID, name: "New", document: DOCUMENT })
      : client.createPageCopy({ sourceDataPageId: DATA_PAGE_ID, name: "Copy", document: DOCUMENT });
    const rejected = expect(request).rejects.toThrow("account changed");
    await vi.waitFor(() => expect(completeRequest).toHaveBeenCalled());
    authChanged("SIGNED_IN", createPartialDoubleForTest<Session>({ access_token: "other-token", user: { id: "other-user" } }));
    pending.resolve({ data: operation === "load" ? { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null } : DATA_PAGE_ID, error: null });
    await rejected;
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps a loaded page's association when its own account refreshes during the request", async () => {
    const { client, completeRequest, authChanged, fetch } = createTestClient();
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof completeRequest>>>();
    completeRequest.mockReturnValueOnce(pending.promise);
    const loading = client.getDraft({ dataPageId: DATA_PAGE_ID });
    await vi.waitFor(() => expect(completeRequest).toHaveBeenCalled());
    authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
    pending.resolve({ data: { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null }, error: null });
    await loading;
    expect(client.saveDraftWhileClosing(SAVE)).toBe(true);
    expect(fetch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({
      headers: expect.objectContaining({ authorization: "Bearer refreshed-token" }),
    }));
  });

  it.each(["previous", "next"])("does not launch an old document's RPC when session setup resolves the %s account after a switch", async (resolvedAccount) => {
    const { client, response, getSession, authChanged, rpc } = createTestClient();
    response.data = { data_page_id: DATA_PAGE_ID, document: STORED, revision: 3, updated_at: "today", updated_by: null };
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    getSession.mockClear();
    const nextSession = createPartialDoubleForTest<Session>({ access_token: "other-token", user: { id: "other-user" } });
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    const rejected = expect(saving).rejects.toThrow("account changed");
    await vi.waitFor(() => expect(getSession).toHaveBeenCalled());
    authChanged("SIGNED_IN", nextSession);
    pending.resolve({ data: { session: resolvedAccount === "previous" ? makeSession() : nextSession }, error: null });
    await rejected;
    expect(rpc).not.toHaveBeenCalled();
  });

  it("uses the same account's refreshed token when request setup is pending", async () => {
    const { client, getSession, authChanged, rpc, requestHeaders } = createTestClient();
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    await vi.waitFor(() => expect(getSession).toHaveBeenCalled());
    authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
    pending.resolve({ data: { session: makeSession() }, error: null });
    await saving;
    expect(rpc).toHaveBeenCalledOnce();
    expect(requestHeaders).toEqual([["Authorization", "Bearer refreshed-token"]]);
  });

  it("rejects the first request if initial session A is followed by sign-out and session B", async () => {
    const { client, getSession, authChanged, rpc } = createTestClient();
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    const rejected = expect(saving).rejects.toThrow("account changed");
    await vi.waitFor(() => expect(getSession).toHaveBeenCalled());
    authChanged("INITIAL_SESSION", makeSession());
    authChanged("SIGNED_OUT", null);
    const nextSession = createPartialDoubleForTest<Session>({ access_token: "other-token", user: { id: "other-user" } });
    authChanged("SIGNED_IN", nextSession);
    pending.resolve({ data: { session: nextSession }, error: null });
    await rejected;
    expect(rpc).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
  });

  it("does not restore an unload token from a session read completed after sign-out", async () => {
    const { client, getSession, authChanged, fetch } = createTestClient();
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    const rejected = expect(saving).rejects.toThrow("account changed");
    await vi.waitFor(() => expect(getSession).toHaveBeenCalled());
    authChanged("SIGNED_OUT", null);
    pending.resolve({ data: { session: makeSession() }, error: null });
    await rejected;
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
