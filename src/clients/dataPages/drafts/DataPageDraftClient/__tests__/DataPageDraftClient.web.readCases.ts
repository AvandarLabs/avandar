import { describe, expect, it } from "vitest";
import {
  createTestClient,
  DATA_PAGE_ID,
  STORED,
  USER_ID,
} from "./DataPageDraftClientTestFixtures";
import type { User } from "$/models/User/User";

describe("DataPageDraftClient on the web", () => {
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
    completeRequest
      .mockResolvedValueOnce(response)
      .mockRejectedValueOnce(offline);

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
  ])(
    "treats a cached draft miss as $expected if the live count is $count",
    async ({ count, expected }) => {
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
        await expect(read).rejects.toMatchObject({
          name: "DraftAppearedError",
        });
      }
      expect(queryOps.slice(-4)).toEqual([
        ["from", "data_pages__drafts"],
        ["select", "data_page_id", { head: true, count: "exact" }],
        ["eq", "data_page_id", DATA_PAGE_ID],
        ["retry", false],
      ]);
    },
  );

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
});
