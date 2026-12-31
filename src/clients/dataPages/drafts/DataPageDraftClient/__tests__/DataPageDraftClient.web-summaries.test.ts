import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createTestClient,
  DATA_PAGE_ID,
  makeSession,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import type { Session } from "@supabase/supabase-js";

function makeSummaryRows(count: number) {
  return Array.from({ length: count }, (_, index) => {
    return {
      data_page_id: `34000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      title: `Page ${index + 1}`,
      revision: index + 1,
      updated_at: "today",
      data_pages: { workspace_id: WORKSPACE_ID },
    };
  });
}

describe("DataPageDraftClient on the web", () => {
  it("gives workspace-filtered titles and dates without requesting documents", async () => {
    const { client, response, queryOps } = createTestClient();
    response.data = [
      {
        data_page_id: DATA_PAGE_ID,
        title: "Title",
        revision: 2,
        updated_at: "today",
        data_pages: { workspace_id: WORKSPACE_ID },
      },
    ];
    await expect(
      client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
    ).resolves.toEqual([
      {
        dataPageId: DATA_PAGE_ID,
        title: "Title",
        revision: 2,
        updatedAt: "today",
      },
    ]);
    expect(queryOps).toContainEqual([
      "select",
      "data_page_id, revision, updated_at, title:document->header->>title, data_pages!inner(workspace_id)",
    ]);
    expect(queryOps).toContainEqual([
      "eq",
      "data_pages.workspace_id",
      WORKSPACE_ID,
    ]);
  });

  it("reads every summary beyond the server row cap with one pinned account and token", async () => {
    const {
      client,
      completeRequest,
      queryOps,
      requestHeaders,
      getSession,
      authChanged,
    } = createTestClient();
    const rows = makeSummaryRows(1_001);
    completeRequest
      .mockImplementationOnce(async () => {
        authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
        return { data: rows.slice(0, 1_000), error: null };
      })
      .mockResolvedValueOnce({ data: rows.slice(1_000), error: null });
    await expect(
      client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
    ).resolves.toEqual(
      rows.map((row) => {
        return {
          dataPageId: row.data_page_id,
          title: row.title,
          revision: row.revision,
          updatedAt: row.updated_at,
        };
      }),
    );
    expect(completeRequest).toHaveBeenCalledTimes(2);
    expect(getSession).toHaveBeenCalledOnce();
    expect(
      queryOps.filter(([method]) => {
        return method === "order";
      }),
    ).toEqual([
      ["order", "data_page_id", { ascending: true }],
      ["order", "data_page_id", { ascending: true }],
    ]);
    expect(
      queryOps.filter(([method]) => {
        return method === "limit";
      }),
    ).toEqual([
      ["limit", 1_000],
      ["limit", 1_000],
    ]);
    expect(queryOps).toContainEqual([
      "gt",
      "data_page_id",
      rows[999]?.data_page_id,
    ]);
    expect(requestHeaders).toEqual([
      ["Authorization", "Bearer test-token"],
      ["Authorization", "Bearer test-token"],
    ]);
  });

  it("reads an empty final page when the summary count equals the page limit", async () => {
    const { client, completeRequest } = createTestClient();
    completeRequest
      .mockResolvedValueOnce({ data: makeSummaryRows(1_000), error: null })
      .mockResolvedValueOnce({ data: [], error: null });
    expect(
      await client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
    ).toHaveLength(1_000);
    expect(completeRequest).toHaveBeenCalledTimes(2);
  });

  it.each(["Network unavailable", "Access denied"])(
    "rejects all summaries when a later page fails with %s",
    async (message) => {
      const { client, completeRequest } = createTestClient();
      const error = new Error(message);
      completeRequest
        .mockResolvedValueOnce({ data: makeSummaryRows(1_000), error: null })
        .mockRejectedValueOnce(error);
      await expect(
        client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
      ).rejects.toBe(error);
      expect(completeRequest).toHaveBeenCalledTimes(2);
    },
  );

  it("does not request another summary page after the account changes", async () => {
    const { client, completeRequest, authChanged } = createTestClient();
    completeRequest.mockImplementationOnce(async () => {
      authChanged(
        "SIGNED_IN",
        createPartialDoubleForTest<Session>({
          access_token: "b-token",
          user: { id: "account-b" },
        }),
      );
      return { data: makeSummaryRows(1_000), error: null };
    });
    await expect(
      client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
    ).rejects.toThrow("account");
    expect(completeRequest).toHaveBeenCalledOnce();
  });

  it("does not return accumulated summaries when the account changes during a later page", async () => {
    const { client, completeRequest, authChanged } = createTestClient();
    completeRequest
      .mockResolvedValueOnce({ data: makeSummaryRows(1_000), error: null })
      .mockImplementationOnce(async () => {
        authChanged("SIGNED_OUT", null);
        return { data: [], error: null };
      });
    await expect(
      client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
    ).rejects.toThrow("account");
    expect(completeRequest).toHaveBeenCalledTimes(2);
  });

  it("rejects summary pages whose cursor does not advance", async () => {
    const { client, completeRequest } = createTestClient();
    completeRequest.mockResolvedValue({
      data: makeSummaryRows(1_000),
      error: null,
    });
    await expect(
      client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
    ).rejects.toThrow("cursor");
  });
});
