import { describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import {
  ACCOUNT_ID,
  DATA_PAGE_ID,
  DRAFT,
  PAGE,
  setUpWorkspaceStore,
  WORKSPACE_ID,
} from "./createWorkspaceDataPageStore.fixtures";
import type { User } from "$/models/User/User";

describe("createWorkspaceDataPageStore", () => {
  it("sends a changed type again if its first write failed", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "failed",
    });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(
      client.saveDraft.mock.calls.map(([request]) => {
        return request.pageType;
      }),
    ).toEqual(["article", "article"]);
  });

  it("waits for the next type change when a successful draft write skips the type", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    let storedType = "blank";
    let hasPublishClaim = true;
    client.saveDraft.mockImplementation(
      async ({ expectedRevision, pageType }) => {
        if (!hasPublishClaim && pageType !== undefined) {
          storedType = pageType;
        }
        return { status: "saved", revision: expectedRevision + 1 };
      },
    );

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.saveDraft.mock.lastCall?.[0]).toHaveProperty(
      "pageType",
      "article",
    );
    expect(storedType).toBe("blank");
    hasPublishClaim = false;
    await store.save(PAGE, 5, "article");
    expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty("pageType");
    expect(storedType).toBe("blank");
    await store.save(PAGE, 6, "donor_report");
    expect(storedType).toBe("donor_report");
    expect(client.saveDraft).toHaveBeenCalledTimes(3);
  });

  it("confirms a lost reply using the type from the same draft read despite stale page metadata", async () => {
    const { store, client, getPageType } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "failed",
    });
    client.getDraft.mockImplementationOnce(async ({ includePageType }) => {
      return {
        ...DRAFT,
        revision: 5,
        ...(includePageType ? { pageType: "article" } : {}),
      };
    });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.getDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      includePageType: true,
      expectedAccountId: ACCOUNT_ID,
    });
    expect(getPageType).not.toHaveBeenCalled();
    await store.save(PAGE, 5, "article");
    expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty("pageType");
  });

  it("writes the undone type after recovering a type-only save with a lost reply", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.saveDraft
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "failed",
    });
    client.getDraft.mockResolvedValueOnce({
      ...DRAFT,
      revision: 5,
      pageType: "article",
    });

    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
      pageType: "blank",
    });
  });

  it("accepts an identical document saved with a different type without overwriting it", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.saveDraft
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    await store.save(PAGE, 4, "article");
    client.getDraft.mockResolvedValueOnce({
      ...DRAFT,
      revision: 5,
      pageType: "donor_report",
    });

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    await expect(store.save(PAGE, 5, "article")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty("pageType");
  });

  it("saves newer typing after the list changes a page type following a lost reply", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "failed",
    });
    client.getDraft.mockResolvedValueOnce({
      ...DRAFT,
      revision: 5,
      pageType: "donor_report",
    });

    const changed = { ...PAGE, header: { title: "More cases" } };
    await expect(store.save(changed, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      document: changed,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
    });
  });

  it("recovers an unanswered save when the stored type could not be read before writing", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft
      .mockResolvedValueOnce({ status: "saved", revision: 5 })
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 7 });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    client.getDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const changed = { ...PAGE, header: { title: "More cases" } };
    await expect(store.save(changed, 5, "article")).resolves.toEqual({
      status: "failed",
    });
    expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty("pageType");
    client.getDraft.mockResolvedValue({
      ...DRAFT,
      document: DataPageDocument.toJson(changed),
      revision: 6,
      pageType: "article",
    });

    await expect(store.save(changed, 5, "article")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    await expect(store.save(changed, 6, "article")).resolves.toEqual({
      status: "saved",
      revision: 7,
    });
    expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty("pageType");
  });

  it("keeps the stored type after recovering a save whose type publishing skipped", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "failed",
    });
    expect(client.saveDraft.mock.lastCall?.[0]).toHaveProperty(
      "pageType",
      "article",
    );
    // Publishing commits the draft revision but skips the type change.
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    await expect(store.save(PAGE, 5, "article")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty("pageType");
  });

  it("keeps saving after the author stays when a closing type change gets no reply", async () => {
    vi.useFakeTimers();
    try {
      const { store, client } = setUpWorkspaceStore();
      await store.load();
      const closing = Promise.withResolvers<number | undefined>();
      client.saveDraftWhileClosing.mockImplementation(({ onHandoff }) => {
        onHandoff?.(closing.promise);
        return true;
      });
      expect(store.saveWhileClosing?.(PAGE, 4, "article")).toBe(true);
      expect(client.saveDraftWhileClosing.mock.lastCall?.[0]).toHaveProperty(
        "pageType",
        "article",
      );
      client.getDraft.mockResolvedValueOnce({
        ...DRAFT,
        revision: 5,
        pageType: "donor_report",
      });
      client.saveDraft
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 6 });

      const retry = store.save(PAGE, 4, "article");
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(retry).resolves.toEqual({ status: "saved", revision: 5 });
      await expect(store.save(PAGE, 5, "article")).resolves.toEqual({
        status: "saved",
        revision: 6,
      });
      expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty(
        "pageType",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the list's type when the last unanswered selection repeats an earlier one", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft.mockRejectedValue(new TypeError("Failed to fetch"));
    expect((await store.save(PAGE, 4, "article")).status).toBe("failed");
    expect((await store.save(PAGE, 4, "dashboard")).status).toBe("failed");
    expect((await store.save(PAGE, 4, "article")).status).toBe("failed");
    client.getDraft.mockResolvedValueOnce({
      ...DRAFT,
      revision: 5,
      pageType: "donor_report",
    });
    client.saveDraft
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.saveDraft).toHaveBeenCalledTimes(4);
    await expect(store.save(PAGE, 5, "article")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
    });
  });

  it("sends a new editor selection after recovering a save with the list's type", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "failed",
    });
    client.getDraft.mockResolvedValueOnce({
      ...DRAFT,
      revision: 5,
      pageType: "donor_report",
    });

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
      pageType: "article",
    });
  });

  it("hands over a changed type while closing and omits an unchanged one", () => {
    const { store, client } = setUpWorkspaceStore();
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(true);
    expect(store.saveWhileClosing?.(PAGE, 4, "article")).toBe(true);
    expect(client.saveDraftWhileClosing.mock.calls[0]?.[0]).not.toHaveProperty(
      "pageType",
    );
    expect(client.saveDraftWhileClosing.mock.calls[1]?.[0]).toHaveProperty(
      "pageType",
      "article",
    );
  });

  it.each([ACCOUNT_ID, "another-account" as User.Id, undefined])(
    "returns the author of the conflicting revision: %s",
    async (updatedBy) => {
      const { store, client } = setUpWorkspaceStore();
      client.saveDraft.mockResolvedValueOnce({ status: "stale" });
      client.getDraft.mockResolvedValueOnce({
        ...DRAFT,
        revision: 5,
        updatedBy,
      });
      const result = await store.save(PAGE, 4, "blank");
      expect(result).toMatchObject({ status: "stale" });
      if (result.status === "stale") {
        expect(result.updatedBy).toBe(updatedBy);
      }
    },
  );

  it("invalidates page and account-scoped draft lists after saving", async () => {
    const { store, client, queryClient } = setUpWorkspaceStore();
    const pagesKey = DataPageClient.QueryKeys.getAll();
    const summariesKey = [
      ...dataPageDraftKeys.summaries(WORKSPACE_ID),
      ACCOUNT_ID,
    ];
    queryClient.setQueryData(pagesKey, []);
    queryClient.setQueryData(summariesKey, []);
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.saveDraft).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 4,
      expectedAccountId: ACCOUNT_ID,
    });
    expect(queryClient.getQueryState(pagesKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(summariesKey)?.isInvalidated).toBe(true);
  });
});
