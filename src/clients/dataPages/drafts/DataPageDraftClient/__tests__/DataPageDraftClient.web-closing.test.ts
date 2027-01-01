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
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDraftClientApi } from "../DataPageDraftClient.types";
import type { Session } from "@supabase/supabase-js";

const SAVE = {
  dataPageId: DATA_PAGE_ID,
  document: DOCUMENT,
  expectedRevision: 3,
};

function _observeClosingSave(
  client: Readonly<DataPageDraftClientApi>,
): Promise<Array<number | undefined>> {
  const replies: Array<Promise<number | undefined>> = [];
  const handedOff = client.saveDraftWhileClosing({
    ...SAVE,
    onHandoff: (reply) => {
      replies.push(reply);
    },
  });
  expect(handedOff).toBe(true);
  return Promise.all(replies);
}

describe("DataPageDraftClient on the web", () => {
  it.each([
    { body: "4", status: 200, expected: 4 },
    { body: "5", status: 200, expected: undefined },
    { body: '"4"', status: 200, expected: undefined },
    { body: "invalid", status: 200, expected: undefined },
    { body: "4", status: 409, expected: undefined },
  ])(
    "reports only an acknowledged successor for closing response $status with $body",
    async ({ body, status, expected }) => {
      const { client, fetch } = createTestClient();
      await client.saveDraft(SAVE);
      fetch.mockResolvedValueOnce(new Response(body, { status }));
      await expect(_observeClosingSave(client)).resolves.toEqual([expected]);
    },
  );

  it("ignores a closing reply after signing out and back into the same account", async () => {
    const { client, fetch, authChanged } = createTestClient();
    await client.saveDraft(SAVE);
    const response = Promise.withResolvers<Response>();
    fetch.mockReturnValueOnce(response.promise);
    const replies = _observeClosingSave(client);
    authChanged("SIGNED_OUT", null);
    authChanged("SIGNED_IN", makeSession());
    response.resolve(new Response("4"));
    await expect(replies).resolves.toEqual([undefined]);
  });

  it("leaves a closing write unconfirmed when fetch rejects", async () => {
    const { client, fetch } = createTestClient();
    await client.saveDraft(SAVE);
    fetch.mockRejectedValueOnce(new TypeError("Offline"));
    const replies = _observeClosingSave(client);
    await expect(replies).resolves.toEqual([undefined]);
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
    expect(fetch).toHaveBeenCalledWith(
      "https://example.test/rest/v1/rpc/rpc_data_pages__save_draft",
      {
        method: "POST",
        keepalive: true,
        body: JSON.stringify({
          p_data_page_id: DATA_PAGE_ID,
          p_expected_revision: 3,
          p_document: DataPageDocument.toJson(DOCUMENT),
        }),
        headers: {
          apikey: "test-api-key",
          authorization: "Bearer test-token",
          "content-type": "application/json",
        },
      },
    );
  });

  it("includes the page type in a closing save with one", async () => {
    const { client, fetch } = createTestClient();
    await client.saveDraft(SAVE);
    expect(
      client.saveDraftWhileClosing({ ...SAVE, pageType: "article" }),
    ).toBe(true);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "https://example.test/rest/v1/rpc/rpc_data_pages__save_draft",
      expect.objectContaining({
        body: JSON.stringify({
          p_data_page_id: DATA_PAGE_ID,
          p_expected_revision: 3,
          p_document: DataPageDocument.toJson(DOCUMENT),
          p_page_type: "article",
        }),
      }),
    );
  });

  it("hands off the first edit after loading a draft without a normal save", async () => {
    const { client, response, fetch, rpc, requestHeaders } = createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updated_at: "today",
      updated_by: null,
    };
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(client.saveDraftWhileClosing(SAVE)).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    expect(rpc).not.toHaveBeenCalled();
    expect(requestHeaders).toEqual([["Authorization", "Bearer test-token"]]);
  });

  it("hands off the first edit after creating a page without a normal save", async () => {
    const { client, response, fetch, rpc, requestHeaders } = createTestClient();
    response.data = DATA_PAGE_ID;
    const dataPageId = await client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "New",
      document: DOCUMENT,
    });
    expect(
      client.saveDraftWhileClosing({
        ...SAVE,
        dataPageId,
        expectedRevision: 1,
      }),
    ).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledOnce();
    expect(requestHeaders).toEqual([["Authorization", "Bearer test-token"]]);
  });

  it("hands off the first edit to a new copy without associating its source page", async () => {
    const { client, response, fetch } = createTestClient();
    const copyId = "34000000-0000-4000-8000-000000000005" as DataPage.Id;
    response.data = copyId;
    await client.createPageCopy({
      sourceDataPageId: DATA_PAGE_ID,
      name: "Copy",
      document: DOCUMENT,
    });
    expect(
      client.saveDraftWhileClosing({
        ...SAVE,
        dataPageId: copyId,
        expectedRevision: 1,
      }),
    ).toBe(true);
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not associate a page when loading returns no draft", async () => {
    const { client, fetch } = createTestClient();
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["conversion", "serialization"])(
    "returns false when document %s throws before a closing save",
    async (failure) => {
      const { client, fetch } = createTestClient();
      await client.saveDraft(SAVE);
      const document =
        failure === "conversion"
          ? {
              ...DOCUMENT,
              get blocks(): DataPageDocument.T["blocks"] {
                throw new Error("Cannot convert document blocks");
              },
            }
          : {
              ...DOCUMENT,
              header: {
                get title(): string {
                  throw new Error("Cannot serialize document title");
                },
              },
            };
      expect(client.saveDraftWhileClosing({ ...SAVE, document })).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("does not send more than 60,000 encoded bytes while closing", async () => {
    const { client, fetch } = createTestClient();
    await client.saveDraft(SAVE);
    expect(
      client.saveDraftWhileClosing({
        ...SAVE,
        document: { ...DOCUMENT, header: { title: "é".repeat(30_000) } },
      }),
    ).toBe(false);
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
    expect(fetch).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          authorization: "Bearer refreshed-token",
        }),
      }),
    );
    authChanged("SIGNED_OUT", null);
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not submit the old page under a different account after a session change", async () => {
    const { client, fetch, authChanged } = createTestClient();
    await client.saveDraft(SAVE);
    authChanged(
      "SIGNED_IN",
      createPartialDoubleForTest<Session>({
        access_token: "other-token",
        user: { id: "other-user" },
      }),
    );
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not hand off a loaded page after the account switches", async () => {
    const { client, response, fetch, authChanged } = createTestClient();
    response.data = {
      data_page_id: DATA_PAGE_ID,
      document: STORED,
      revision: 3,
      updated_at: "today",
      updated_by: null,
    };
    await client.getDraft({ dataPageId: DATA_PAGE_ID });
    authChanged(
      "SIGNED_IN",
      createPartialDoubleForTest<Session>({
        access_token: "other-token",
        user: { id: "other-user" },
      }),
    );
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
