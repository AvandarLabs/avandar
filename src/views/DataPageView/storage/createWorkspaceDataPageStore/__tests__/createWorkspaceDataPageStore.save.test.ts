/** Covers draft saves, conflicts, closing handoff and account changes. */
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

function _setUpClosingSave(): ReturnType<typeof setUpWorkspaceStore> & {
  closing: PromiseWithResolvers<number | undefined>;
} {
  const setup = setUpWorkspaceStore();
  const closing = Promise.withResolvers<number | undefined>();
  setup.client.saveDraftWhileClosing.mockImplementation(({ onHandoff }) => {
    onHandoff?.(closing.promise);
    return true;
  });
  return { ...setup, closing };
}

describe("createWorkspaceDataPageStore", () => {
  it.each(["account-b" as User.Id, undefined])(
    "recovers a lost reply when the base revision has another author: %s",
    async (updatedBy) => {
      const { store, client } = setUpWorkspaceStore();
      client.getDraft.mockImplementationOnce(async () => { throw new TypeError("Failed to fetch"); });
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, pageType: undefined, updatedBy });
      await store.load();
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, updatedBy });
      client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      const changed = { ...PAGE, header: { title: "More cases" } };
      await expect(store.save(changed, 4, "blank")).resolves.toEqual({ status: "failed" });
      client.getDraft.mockResolvedValue({ ...DRAFT, revision: 5, document: DataPageDocument.toJson(changed) });
      client.saveDraft.mockResolvedValue({ status: "stale" });
      await expect(store.save(changed, 4, "blank")).resolves.toEqual({ status: "saved", revision: 5 });
    },
  );

  it.each(["article", "blank"] as const)(
    "recovers an unanswered omitted-type write after an acknowledged selection leaves the stored type %s",
    async (storedTypeAfterSelection) => {
      const { store, client } = setUpWorkspaceStore();
      let stored = DRAFT;
      let loseReply = false;
      client.getDraft.mockImplementation(async () => stored);
      client.saveDraft.mockImplementation(async ({ document, expectedRevision, pageType }) => {
        if (expectedRevision !== stored.revision) {
          return { status: "stale" };
        }
        const revision = expectedRevision + 1;
        const storedType = revision === 5 ? storedTypeAfterSelection : pageType ?? stored.pageType;
        stored = { ...stored, document: DataPageDocument.toJson(document), revision, pageType: storedType };
        if (loseReply) {
          loseReply = false;
          throw new TypeError("Failed to fetch");
        }
        return { status: "saved", revision };
      });
      await store.load();
      await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "saved", revision: 5 });
      const changed = { ...PAGE, header: { title: "More cases" } };
      loseReply = true;
      await expect(store.save(changed, 5, "article")).resolves.toEqual({ status: "failed" });
      await expect(store.save(changed, 5, "article")).resolves.toEqual({ status: "saved", revision: 6 });
      await expect(store.save(changed, 6, "article")).resolves.toEqual({ status: "saved", revision: 7 });
      expect(stored.pageType).toBe(storedTypeAfterSelection);
      expect(client.saveDraft.mock.calls.slice(1).map(([request]) => Object.hasOwn(request, "pageType"))).toEqual([false, false, false]);
      expect(client.getDraft.mock.calls).toHaveLength(3);

      await expect(store.save(changed, 7, "donor_report")).resolves.toEqual({ status: "saved", revision: 8 });
      expect(stored.pageType).toBe("donor_report");
    },
  );

  it.each([
    { cache: "empty", offlineDraft: undefined },
    { cache: "outdated", offlineDraft: DRAFT },
  ])(
    "recovers a lost reply after retrying a content edit from an $cache offline cache",
    async ({ offlineDraft }) => {
      const { store, client } = setUpWorkspaceStore();
      await store.load();
      await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
        status: "saved",
        revision: 5,
      });

      const changed = { ...PAGE, header: { title: "More cases" } };
      client.getDraft.mockResolvedValue(offlineDraft);
      client.saveDraft.mockRejectedValue(new TypeError("Failed to fetch"));
      await expect(store.save(changed, 5, "article")).resolves.toEqual({
        status: "failed",
      });

      // The retry can read the original revision and commits without a reply.
      const base = { ...DRAFT, revision: 5, pageType: "article" } as const;
      client.getDraft.mockResolvedValue(base);
      await expect(store.save(changed, 5, "article")).resolves.toEqual({
        status: "failed",
      });
      expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty("pageType");

      client.getDraft.mockResolvedValue({
        ...base,
        document: DataPageDocument.toJson(changed),
        revision: 6,
      });
      client.saveDraft.mockResolvedValue({ status: "stale" });
      await expect(store.save(changed, 5, "article")).resolves.toEqual({
        status: "saved",
        revision: 6,
      });
    },
  );

  it.each(["article", "blank"] as const)(
    "keeps a competing same-account type after an unanswered type-omitting save and a %s retry",
    async (retryType) => {
      const { store, client } = setUpWorkspaceStore();
      await store.load();
      client.saveDraft
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 6 });
      await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
      client.getDraft.mockImplementationOnce(async ({ includePageType }) => {
        return { ...DRAFT, revision: 5, ...(includePageType ? { pageType: "donor_report" } : {}) };
      });
      await expect(store.save(PAGE, 4, retryType)).resolves.toEqual({
        status: "stale",
        updatedBy: ACCOUNT_ID,
      });
      expect(client.saveDraft).toHaveBeenCalledTimes(2);
    },
  );

  it.each([4, 5])("preserves a competing type after a claimed selection when the base type read returns revision %i", async (baseRevision) => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft
      .mockResolvedValueOnce({ status: "saved", revision: 5 })
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" });
    await store.save(PAGE, 4, "article");
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: baseRevision, pageType: "blank" });
    await expect(store.save(PAGE, 5, "article")).resolves.toEqual({ status: "failed" });
    client.getDraft.mockResolvedValue({ ...DRAFT, revision: 6, pageType: "article" });
    await expect(store.save(PAGE, 5, "article")).resolves.toEqual({
      status: "stale",
      updatedBy: ACCOUNT_ID,
    });
  });

  it("keeps a desktop commit as evidence until the opening account returns", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    client.saveDraft
      .mockResolvedValueOnce({ status: "saved-awaiting-account", revision: 5 })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined);
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "failed" });
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toEqual({ status: "saved", revision: 6 });
    expect(client.saveDraft).toHaveBeenLastCalledWith(expect.objectContaining({
      expectedRevision: 5,
      pageType: "donor_report",
    }));
  });

  it("sends the type only when it differs from the loaded or last confirmed type", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, pageType: "dashboard" });
    await store.load();
    client.saveDraft
      .mockResolvedValueOnce({ status: "saved", revision: 5 })
      .mockResolvedValueOnce({ status: "saved", revision: 6 })
      .mockResolvedValueOnce({ status: "saved", revision: 7 })
      .mockResolvedValueOnce({ status: "saved", revision: 8 });

    await store.save(PAGE, 4, "dashboard");
    await store.save(PAGE, 5, "article");
    await store.save(PAGE, 6, "article");
    await store.save(PAGE, 7, "dashboard");

    const requests = client.saveDraft.mock.calls.map(([request]) => request);
    expect(requests[0]).not.toHaveProperty("pageType");
    expect(requests[1]).toHaveProperty("pageType", "article");
    expect(requests[2]).not.toHaveProperty("pageType");
    expect(requests[3]).toHaveProperty("pageType", "dashboard");
  });

  it("sends a changed type again if its first write failed", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "failed" });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "saved", revision: 5 });
    expect(client.saveDraft.mock.calls.map(([request]) => request.pageType)).toEqual([
      "article",
      "article",
    ]);
  });

  it("waits for the next type change when a successful draft write skips the type", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    let storedType = "blank";
    let hasPublishClaim = true;
    client.saveDraft.mockImplementation(async ({ expectedRevision, pageType }) => {
      if (!hasPublishClaim && pageType !== undefined) {
        storedType = pageType;
      }
      return { status: "saved", revision: expectedRevision + 1 };
    });

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "saved", revision: 5 });
    expect(client.saveDraft.mock.lastCall?.[0]).toHaveProperty("pageType", "article");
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
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "failed" });
    client.getDraft.mockImplementationOnce(async ({ includePageType }) => {
      return { ...DRAFT, revision: 5, ...(includePageType ? { pageType: "article" } : {}) };
    });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "saved", revision: 5 });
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
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "failed" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5, pageType: "article" });

    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "saved", revision: 6 });
    expect(client.saveDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
      pageType: "blank",
    });
  });

  it("refuses to replace an identical document saved with a different type", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.saveDraft
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ status: "stale" });
    await store.save(PAGE, 4, "article");
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5, pageType: "donor_report" });

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "stale",
      updatedBy: ACCOUNT_ID,
    });
  });

  it("hands over a changed type while closing and omits an unchanged one", () => {
    const { store, client } = setUpWorkspaceStore();
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(true);
    expect(store.saveWhileClosing?.(PAGE, 4, "article")).toBe(true);
    expect(client.saveDraftWhileClosing.mock.calls[0]?.[0]).not.toHaveProperty("pageType");
    expect(client.saveDraftWhileClosing.mock.calls[1]?.[0]).toHaveProperty("pageType", "article");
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

  it("counts a save as done when its answer was lost despite stored key order", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await store.save(PAGE, 4, "blank")).toEqual({ status: "failed" });
    client.saveDraft.mockResolvedValueOnce({ status: "stale" });
    const json = DataPageDocument.toJson(PAGE);
    if (json === null || typeof json !== "object" || Array.isArray(json)) {
      throw new Error("Expected the serialized page to be an object");
    }
    client.getDraft.mockResolvedValueOnce({
      ...DRAFT,
      revision: 5,
      document: Object.fromEntries(Object.entries(json).reverse()),
    });
    expect(await store.save(PAGE, 4, "blank")).toEqual({ status: "saved", revision: 5 });
    expect(client.saveDraft).toHaveBeenCalledTimes(2);
  });

  it("saves newer typing from the revision whose answer was lost", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await store.save(PAGE, 4, "blank");
    client.saveDraft
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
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

  it.each([
    { author: "another account", updatedBy: "account-b" as User.Id },
    { author: "an unknown account", updatedBy: undefined },
  ])(
    "does not write over an identical draft by $author after a lost answer",
    async ({ updatedBy }) => {
      const { store, client } = setUpWorkspaceStore();
      await store.load();
      client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
      client.getDraft.mockResolvedValueOnce({
        ...DRAFT,
        revision: 5,
        updatedBy,
      });
      client.saveDraft
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 6 });

      const changed = { ...PAGE, header: { title: "More cases" } };
      await expect(store.save(changed, 4, "blank")).resolves.toMatchObject({
        status: "stale",
      });
      expect(
        client.saveDraft.mock.calls.map(([request]) => {
          return request.expectedRevision;
        }),
      ).toEqual([4, 4]);
    },
  );

  it.each(["committed", "not committed", "conflict"])(
    "retries from the recovered revision after a second lost answer (%s)",
    async (outcome) => {
      const { store, client } = setUpWorkspaceStore();
      await store.load();
      const changed = { ...PAGE, header: { title: "More cases" } };
      let stored = DRAFT;
      client.getDraft.mockImplementation(async () => {
        return stored;
      });
      client.saveDraft.mockImplementation(
        async ({ document, expectedRevision }) => {
          if (expectedRevision !== stored.revision) {
            return { status: "stale" };
          }
          if (expectedRevision === 4 || outcome === "committed") {
            stored = {
              ...stored,
              document: DataPageDocument.toJson(document),
              revision: expectedRevision + 1,
            };
          }
          throw new TypeError("Failed to fetch");
        },
      );

      await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
      await expect(store.save(changed, 4, "blank")).resolves.toEqual({
        status: "failed",
      });
      expect(stored.revision).toBe(outcome === "committed" ? 6 : 5);
      if (outcome === "conflict") {
        // Another editor restored the same text as our first write.
        stored = {
          ...DRAFT,
          revision: 6,
          updatedBy: "another-editor" as User.Id,
        };
      }
      client.saveDraft.mockImplementation(async ({ expectedRevision }) => {
        return expectedRevision === stored.revision
          ? { status: "saved", revision: expectedRevision + 1 }
          : { status: "stale" };
      });
      await expect(store.save(changed, 4, "blank")).resolves.toEqual(
        outcome === "conflict"
          ? { status: "stale", updatedBy: "another-editor" }
          : { status: "saved", revision: 6 },
      );
      expect(
        client.saveDraft.mock.calls.map(([request]) => {
          return request.expectedRevision;
        }),
      ).toEqual([4, 4, 5, 5]);
    },
  );

  it("never treats a rejected write as its own after a failed conflict read", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraft.mockResolvedValue({ status: "stale" });
    client.getDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
  });

  it.each([
    { revision: 5, document: { ...PAGE, header: { title: "Someone else's" } } },
    { revision: 6, document: PAGE },
  ])(
    "refuses a newer draft not confirmed by the lost save: %j",
    async (stored) => {
      const { store, client } = setUpWorkspaceStore();
      await store.load();
      client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      await store.save(PAGE, 4, "blank");
      client.saveDraft.mockResolvedValueOnce({ status: "stale" });
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, ...stored });
      await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
        status: "stale",
      });
      expect(client.saveDraft).toHaveBeenCalledTimes(2);
    },
  );

  it.each([undefined, DRAFT])(
    "retries when reconciliation reads no newer draft: %j",
    async (stored) => {
      const { store, client } = setUpWorkspaceStore();
      client.saveDraft.mockResolvedValueOnce({ status: "stale" });
      client.getDraft.mockResolvedValueOnce(stored);
      await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
    },
  );

  it("recognizes a closing handoff when the restored tab checks its revision", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(true);
    expect(client.saveDraftWhileClosing).toHaveBeenCalledExactlyOnceWith({
      onHandoff: expect.any(Function),
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 4,
      expectedAccountId: ACCOUNT_ID,
    });
    client.saveDraft.mockResolvedValueOnce({ status: "stale" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
  });

  it("accepts the acknowledged closing revision without saving the same edit twice", async () => {
    const { store, client, closing } = _setUpClosingSave();
    await store.load();
    await store.save(PAGE, 4, "article");
    const changed = { ...PAGE, header: { title: "More cases" } };
    expect(store.saveWhileClosing?.(changed, 5, "article")).toBe(true);
    closing.resolve(6);
    await expect(store.save(changed, 5, "article")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft).toHaveBeenCalledOnce();
  });

  it("omits a type skipped during an acknowledged closing save until the selection changes", async () => {
    const { store, client, closing } = _setUpClosingSave();
    await store.load();
    expect(store.saveWhileClosing?.(PAGE, 4, "article")).toBe(true);
    closing.resolve(5);
    client.getDraft.mockResolvedValue({ ...DRAFT, revision: 5 });
    client.saveDraft.mockResolvedValue({ status: "saved", revision: 6 });
    const changed = { ...PAGE, header: { title: "More cases" } };
    await expect(store.save(changed, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      document: changed,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
    });
    client.saveDraft.mockResolvedValue({ status: "saved", revision: 7 });
    await store.save(changed, 6, "donor_report");
    expect(client.saveDraft.mock.lastCall?.[0].pageType).toBe("donor_report");
  });

  it("rejects a closing acknowledgment if the signed-in account changes", async () => {
    const { store, client, getCurrentAccountId, closing } = _setUpClosingSave();
    await store.load();
    expect(store.saveWhileClosing?.(PAGE, 4, "article")).toBe(true);
    closing.resolve(5);
    getCurrentAccountId.mockResolvedValueOnce("account-b" as User.Id);
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "stale" });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "stale" });
    expect(client.saveDraft).not.toHaveBeenCalled();
  });

  it("preserves a newer writer's revision when the closing reply races a stale retry", async () => {
    const { store, client, closing } = _setUpClosingSave();
    await store.load();
    expect(store.saveWhileClosing?.(PAGE, 4, "article")).toBe(true);
    client.saveDraft.mockImplementationOnce(async () => {
      closing.resolve(5);
      return { status: "stale" };
    });
    client.getDraft.mockResolvedValue({ ...DRAFT, revision: 6 });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "stale",
      updatedBy: ACCOUNT_ID,
    });
    expect(client.saveDraft).toHaveBeenCalledOnce();
  });

  it("keeps a competing type when the closing response never arrives", async () => {
    vi.useFakeTimers();
    try {
      const { store, client } = _setUpClosingSave();
      await store.load();
      await store.save(PAGE, 4, "article");
      expect(store.saveWhileClosing?.(PAGE, 5, "article")).toBe(true);
      client.getDraft.mockResolvedValue({ ...DRAFT, revision: 6, pageType: "donor_report" });
      client.saveDraft.mockResolvedValue({ status: "stale" });
      const retry = store.save(PAGE, 5, "article");
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(retry).resolves.toEqual({ status: "stale", updatedBy: ACCOUNT_ID });
      expect(client.saveDraft).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not wait for a closing response before saving an uncommitted edit", async () => {
    const { store } = _setUpClosingSave();
    await store.load();
    expect(store.saveWhileClosing?.(PAGE, 4, "article")).toBe(true);
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
  });

  it("does not claim another save when the closing handoff was refused", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    client.saveDraftWhileClosing.mockReturnValueOnce(false);
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(false);
    client.saveDraft.mockResolvedValueOnce({ status: "stale" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
  });

  it("expires an old store before any ordinary save or later handoff", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId.mockResolvedValue("account-b" as User.Id);
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
    getCurrentAccountId.mockResolvedValue(ACCOUNT_ID);
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();
  });

  it("waits for the same account to return before sending a save", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId.mockResolvedValueOnce(undefined);
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();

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
  });

  it("recognizes a completed save after a temporary session lookup failure", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined);
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.saveDraft).toHaveBeenCalledOnce();
    expect(client.getDraft).not.toHaveBeenCalled();
  });

  it("uses the acknowledged claim-time draft revision for a new type once its account returns", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    let storedRevision = 4;
    let storedType = "blank";
    let hasPublishClaim = true;
    client.saveDraft.mockImplementation(async ({ expectedRevision, pageType }) => {
      if (expectedRevision !== storedRevision) {
        return { status: "stale" };
      }
      if (!hasPublishClaim && pageType !== undefined) {
        storedType = pageType;
      }
      storedRevision += 1;
      return { status: "saved", revision: storedRevision };
    });
    client.getDraft.mockImplementation(async () => {
      return { ...DRAFT, revision: storedRevision };
    });
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined);

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "failed" });
    expect(storedType).toBe("blank");
    expect(store.saveWhileClosing?.(PAGE, 4, "donor_report")).toBe(false);
    hasPublishClaim = false;
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toEqual({ status: "failed" });
    expect(client.saveDraft).toHaveBeenCalledOnce();

    await expect(store.save(PAGE, 4, "donor_report")).resolves.toEqual({ status: "saved", revision: 6 });
    expect(storedType).toBe("donor_report");
    expect(client.saveDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
      pageType: "donor_report",
    });
    expect(client.getDraft).not.toHaveBeenCalled();
  });

  it("discards an acknowledgment if a different account returns first", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce("account-b" as User.Id);

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({ status: "failed" });
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toMatchObject({ status: "stale" });
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toMatchObject({ status: "stale" });
    expect(client.saveDraft).toHaveBeenCalledOnce();
    expect(client.getDraft).not.toHaveBeenCalled();
  });

  it("expires permanently when a different account follows a missing session", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce("account-b" as User.Id);
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({ status: "failed" });
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();
  });
});
