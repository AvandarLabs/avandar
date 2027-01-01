import { describe, expect, it } from "vitest";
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
import type { User } from "$/models/User/User";
import type { Session } from "@supabase/supabase-js";

const SAVE = {
  dataPageId: DATA_PAGE_ID,
  document: DOCUMENT,
  expectedRevision: 3,
};

describe("DataPageDraftClient on the web", () => {
  it("refuses an old editor's save first invoked after another account loads the same page", async () => {
    const { client, response, getSession, authChanged, rpc, fetch } =
      createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updated_at: "today",
      updated_by: null,
    };
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    const nextSession = createPartialDoubleForTest<Session>({
      access_token: "b-token",
      user: { id: "account-b" },
    });
    authChanged("SIGNED_IN", nextSession);
    getSession.mockResolvedValue({
      data: { session: nextSession },
      error: null,
    });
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
    await expect(client.saveDraft(save)).resolves.toEqual({
      status: "saved",
      revision: 4,
    });
    authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
    expect(client.saveDraftWhileClosing(save)).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("refuses a held copy from another account before calling the copy RPC", async () => {
    const { client, response, getSession, authChanged, rpc } =
      createTestClient();
    await client.hasDraft({ dataPageId: DATA_PAGE_ID });
    const nextSession = createPartialDoubleForTest<Session>({
      access_token: "b-token",
      user: { id: "account-b" },
    });
    authChanged("SIGNED_IN", nextSession);
    getSession.mockResolvedValue({
      data: { session: nextSession },
      error: null,
    });
    response.data = DATA_PAGE_ID;
    const copy = {
      sourceDataPageId: DATA_PAGE_ID,
      name: "Copy",
      document: DOCUMENT,
      expectedAccountId: USER_ID as User.Id,
    };
    await expect(client.createPageCopy(copy)).rejects.toThrow("account");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("accepts the originating account for a held copy after token refresh", async () => {
    const { client, response, getSession, authChanged, requestHeaders } =
      createTestClient();
    await client.hasDraft({ dataPageId: DATA_PAGE_ID });
    const session = makeSession("refreshed-token");
    authChanged("TOKEN_REFRESHED", session);
    getSession.mockResolvedValue({ data: { session }, error: null });
    response.data = DATA_PAGE_ID;
    const copy = {
      sourceDataPageId: DATA_PAGE_ID,
      name: "Copy",
      document: DOCUMENT,
      expectedAccountId: USER_ID as User.Id,
    };
    await expect(client.createPageCopy(copy)).resolves.toBe(DATA_PAGE_ID);
    expect(requestHeaders.at(-1)).toEqual([
      "Authorization",
      "Bearer refreshed-token",
    ]);
  });

  it("returns the stored document without changing a key or null", async () => {
    const { client, response, queryOps } = createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updated_at: "today",
      updated_by: null,
    };
    await expect(
      client.getDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toEqual({
      dataPageId: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updatedAt: "today",
      updatedBy: undefined,
    });
    expect(queryOps).toEqual([
      ["from", "data_pages__drafts"],
      ["select", "data_page_id, document, revision, updated_at, updated_by"],
      ["eq", "data_page_id", DATA_PAGE_ID],
      ["maybeSingle"],
    ]);
  });

  it("answers undefined when no row comes back", async () => {
    await expect(
      createTestClient().client.getDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toBeUndefined();
  });

  it("returns the page type and revision from a single authorized draft recovery read", async () => {
    const { client, response, queryOps } = createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 4,
      updated_at: "today",
      updated_by: USER_ID,
      data_pages: { page_type: "article" },
    };
    await expect(
      client.getDraft({
        dataPageId: DATA_PAGE_ID,
        includePageType: true,
        expectedAccountId: USER_ID as User.Id,
      }),
    ).resolves.toMatchObject({
      revision: 4,
      document: STORED,
      pageType: "article",
    });
    expect(queryOps).toEqual([
      ["from", "data_pages__drafts"],
      [
        "select",
        "data_page_id, document, revision, updated_at, updated_by, data_pages(page_type)",
      ],
      ["eq", "data_page_id", DATA_PAGE_ID],
      ["maybeSingle"],
      ["retry", false],
    ]);
  });

  it("refuses a draft recovery read for a different account before querying", async () => {
    const { client, queryOps } = createTestClient();
    await expect(
      client.getDraft({
        dataPageId: DATA_PAGE_ID,
        includePageType: true,
        expectedAccountId: "account-b" as User.Id,
      }),
    ).rejects.toThrow("account");
    expect(queryOps).toEqual([]);
  });

  it("rejects a cached draft whose revision is no longer readable on the server", async () => {
    const { client, response, completeRequest, queryOps, requestHeaders } =
      createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updated_at: "today",
      updated_by: USER_ID,
    };
    completeRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({ data: null, error: null, count: 0 });

    await expect(
      client.getDraft({
        dataPageId: DATA_PAGE_ID,
        includePageType: true,
        expectedAccountId: USER_ID as User.Id,
        verifyCurrent: true,
      }),
    ).rejects.toThrow("Draft changed");
    expect(queryOps.slice(-5)).toEqual([
      ["from", "data_pages__drafts"],
      ["select", "data_page_id", { head: true, count: "exact" }],
      ["eq", "data_page_id", DATA_PAGE_ID],
      ["eq", "revision", 3],
      ["retry", false],
    ]);
    expect(requestHeaders).toEqual([
      ["Authorization", "Bearer test-token"],
      ["Authorization", "Bearer test-token"],
    ]);
  });

  it("rejects a cached draft when live verification is unavailable", async () => {
    const { client, response, completeRequest } = createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updated_at: "today",
      updated_by: USER_ID,
    };
    const offline = new Error("Network unavailable");
    completeRequest.mockResolvedValueOnce(response).mockRejectedValueOnce(offline);

    await expect(
      client.getDraft({
        dataPageId: DATA_PAGE_ID,
        includePageType: true,
        expectedAccountId: USER_ID as User.Id,
        verifyCurrent: true,
      }),
    ).rejects.toBe(offline);
  });

  it.each([
    { count: 0, expected: "legacy" },
    { count: 1, expected: "blocked" },
  ])("treats a cached draft miss as $expected if the live count is $count", async ({ count, expected }) => {
    const { client, completeRequest, queryOps } = createTestClient();
    completeRequest
      .mockResolvedValueOnce({ data: null, error: null, count: null })
      .mockResolvedValueOnce({ data: null, error: null, count });

    const read = client.getDraft({
      dataPageId: DATA_PAGE_ID,
      includePageType: true,
      expectedAccountId: USER_ID as User.Id,
      verifyCurrent: true,
    });
    if (expected === "legacy") {
      await expect(read).resolves.toBeUndefined();
    } else {
      await expect(read).rejects.toMatchObject({ name: "DraftAppearedError" });
    }
    expect(queryOps.slice(-4)).toEqual([
      ["from", "data_pages__drafts"],
      ["select", "data_page_id", { head: true, count: "exact" }],
      ["eq", "data_page_id", DATA_PAGE_ID],
      ["retry", false],
    ]);
  });

  it("returns the draft when the same revision is readable on the server", async () => {
    const { client, response, completeRequest } = createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updated_at: "today",
      updated_by: USER_ID,
    };
    completeRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({ data: null, error: null, count: 1 });

    await expect(
      client.getDraft({
        dataPageId: DATA_PAGE_ID,
        includePageType: true,
        expectedAccountId: USER_ID as User.Id,
        verifyCurrent: true,
      }),
    ).resolves.toMatchObject({ document: STORED, revision: 3 });
  });

  it("rejects a failed read so offline is not taken for no draft", async () => {
    const { client, response } = createTestClient();
    response.error = new Error("Network unavailable");
    await expect(client.getDraft({ dataPageId: DATA_PAGE_ID })).rejects.toBe(
      response.error,
    );
  });

  it("checks draft presence without requesting its document", async () => {
    const { client, response, queryOps } = createTestClient();
    response.data = { data_page_id: DATA_PAGE_ID };
    await expect(client.hasDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBe(
      true,
    );
    expect(queryOps).toContainEqual(["select", "data_page_id"]);
    response.data = null;
    await expect(client.hasDraft({ dataPageId: DATA_PAGE_ID })).resolves.toBe(
      false,
    );
  });

  it("sends save arguments by name and returns the database revision", async () => {
    const { client, response, rpc } = createTestClient();
    response.data = 4;
    await expect(client.saveDraft(SAVE)).resolves.toEqual({
      status: "saved",
      revision: 4,
    });
    expect(rpc).toHaveBeenCalledWith("rpc_data_pages__save_draft", {
      p_data_page_id: DATA_PAGE_ID,
      p_expected_revision: 3,
      p_document: DataPageDocument.toJson(DOCUMENT),
    });
  });

  it("sends the page type when saving a draft with one", async () => {
    const { client, response, rpc } = createTestClient();
    response.data = 4;
    await client.saveDraft({ ...SAVE, pageType: "article" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_data_pages__save_draft", {
      p_data_page_id: DATA_PAGE_ID,
      p_expected_revision: 3,
      p_document: DataPageDocument.toJson(DOCUMENT),
      p_page_type: "article",
    });
  });

  it("says stale when the database refuses the revision", async () => {
    const { client, response } = createTestClient();
    response.error = {
      code: "23514",
      hint: "stale_draft",
      message: "",
      details: null,
    };
    await expect(client.saveDraft(SAVE)).resolves.toEqual({ status: "stale" });
  });

  it("rejects other database errors", async () => {
    const { client, response } = createTestClient();
    response.error = {
      code: "42501",
      hint: "data_page_not_editable",
      message: "",
      details: null,
    };
    await expect(client.saveDraft(SAVE)).rejects.toBe(response.error);
  });

  it("creates a page with one named database call", async () => {
    const { client, response, rpc } = createTestClient();
    response.data = DATA_PAGE_ID;
    await expect(
      client.createPage({
        workspaceId: WORKSPACE_ID,
        name: "New",
        document: DOCUMENT,
      }),
    ).resolves.toBe(DATA_PAGE_ID);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_data_pages__create", {
      p_workspace_id: WORKSPACE_ID,
      p_name: "New",
      p_document: DataPageDocument.toJson(DOCUMENT),
    });
  });

  it("sends the page type when creating a page with one", async () => {
    const { client, response, rpc } = createTestClient();
    response.data = DATA_PAGE_ID;
    await client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "New",
      document: DOCUMENT,
      pageType: "wrapup",
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_data_pages__create", {
      p_workspace_id: WORKSPACE_ID,
      p_name: "New",
      p_document: DataPageDocument.toJson(DOCUMENT),
      p_page_type: "wrapup",
    });
  });

  it.each([DOCUMENT, undefined])(
    "copies a page atomically with document %j",
    async (document) => {
      const { client, response, rpc } = createTestClient();
      response.data = DATA_PAGE_ID;
      await expect(
        client.createPageCopy({
          sourceDataPageId: DATA_PAGE_ID,
          name: "Copy",
          document,
        }),
      ).resolves.toBe(DATA_PAGE_ID);
      expect(rpc).toHaveBeenCalledExactlyOnceWith(
        "rpc_data_pages__create_copy",
        {
          p_source_data_page_id: DATA_PAGE_ID,
          p_name: "Copy",
          p_document: document ? DataPageDocument.toJson(document) : null,
        },
      );
    },
  );

  it("sends the page type when copying a page with an override", async () => {
    const { client, response, rpc } = createTestClient();
    response.data = DATA_PAGE_ID;
    await client.createPageCopy({
      sourceDataPageId: DATA_PAGE_ID,
      name: "Copy",
      document: DOCUMENT,
      pageType: "donor_report",
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_data_pages__create_copy", {
      p_source_data_page_id: DATA_PAGE_ID,
      p_name: "Copy",
      p_document: DataPageDocument.toJson(DOCUMENT),
      p_page_type: "donor_report",
    });
  });
});
