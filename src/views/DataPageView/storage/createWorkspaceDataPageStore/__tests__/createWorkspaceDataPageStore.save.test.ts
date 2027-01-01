import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  ACCOUNT_ID,
  DRAFT,
  PAGE,
  setUpWorkspaceStore,
} from "./createWorkspaceDataPageStore.fixtures";
import type { User } from "$/models/User/User";

describe("createWorkspaceDataPageStore", () => {
  it.each(["account-b" as User.Id, undefined])(
    "recovers a lost reply when the base revision has another author: %s",
    async (updatedBy) => {
      const { store, client } = setUpWorkspaceStore();
      client.getDraft.mockImplementationOnce(async () => {
        throw new TypeError("Failed to fetch");
      });
      client.getDraft.mockResolvedValueOnce({
        ...DRAFT,
        pageType: undefined,
        updatedBy,
      });
      await store.load();
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, updatedBy });
      client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      const changed = { ...PAGE, header: { title: "More cases" } };
      await expect(store.save(changed, 4, "blank")).resolves.toEqual({
        status: "failed",
      });
      client.getDraft.mockResolvedValue({
        ...DRAFT,
        revision: 5,
        document: DataPageDocument.toJson(changed),
      });
      client.saveDraft.mockResolvedValue({ status: "stale" });
      await expect(store.save(changed, 4, "blank")).resolves.toEqual({
        status: "saved",
        revision: 5,
      });
    },
  );

  it.each(["article", "blank"] as const)(
    "recovers an unanswered omitted-type write after an acknowledged selection leaves the stored type %s",
    async (storedTypeAfterSelection) => {
      const { store, client } = setUpWorkspaceStore();
      let stored = DRAFT;
      let loseReply = false;
      client.getDraft.mockImplementation(async () => {
        return stored;
      });
      client.saveDraft.mockImplementation(
        async ({ document, expectedRevision, pageType }) => {
          if (expectedRevision !== stored.revision) {
            return { status: "stale" };
          }
          const revision = expectedRevision + 1;
          const storedType =
            revision === 5
              ? storedTypeAfterSelection
              : (pageType ?? stored.pageType);
          stored = {
            ...stored,
            document: DataPageDocument.toJson(document),
            revision,
            pageType: storedType,
          };
          if (loseReply) {
            loseReply = false;
            throw new TypeError("Failed to fetch");
          }
          return { status: "saved", revision };
        },
      );
      await store.load();
      await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
        status: "saved",
        revision: 5,
      });
      const changed = { ...PAGE, header: { title: "More cases" } };
      loseReply = true;
      await expect(store.save(changed, 5, "article")).resolves.toEqual({
        status: "failed",
      });
      await expect(store.save(changed, 5, "article")).resolves.toEqual({
        status: "saved",
        revision: 6,
      });
      await expect(store.save(changed, 6, "article")).resolves.toEqual({
        status: "saved",
        revision: 7,
      });
      expect(stored.pageType).toBe(storedTypeAfterSelection);
      expect(
        client.saveDraft.mock.calls.slice(1).map(([request]) => {
          return Object.hasOwn(request, "pageType");
        }),
      ).toEqual([false, false, false]);
      expect(client.getDraft.mock.calls).toHaveLength(3);

      await expect(store.save(changed, 7, "donor_report")).resolves.toEqual({
        status: "saved",
        revision: 8,
      });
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
      expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty(
        "pageType",
      );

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
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, pageType: retryType });
      await store.load();
      client.saveDraft
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 6 });
      await expect(store.save(PAGE, 4, retryType)).resolves.toEqual({
        status: "failed",
      });
      client.getDraft.mockImplementationOnce(async ({ includePageType }) => {
        return {
          ...DRAFT,
          revision: 5,
          ...(includePageType ? { pageType: "donor_report" } : {}),
        };
      });
      await expect(store.save(PAGE, 4, retryType)).resolves.toEqual({
        status: "saved",
        revision: 5,
      });
      await expect(store.save(PAGE, 5, retryType)).resolves.toEqual({
        status: "saved",
        revision: 6,
      });
      expect(
        client.saveDraft.mock.calls.map(([request]) => {
          return Object.hasOwn(request, "pageType");
        }),
      ).toEqual([false, false, false]);
    },
  );

  it.each([4, 5])(
    "preserves a competing type after a claimed selection when the base type read returns revision %i",
    async (baseRevision) => {
      const { store, client } = setUpWorkspaceStore();
      await store.load();
      client.saveDraft
        .mockResolvedValueOnce({ status: "saved", revision: 5 })
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 7 });
      await store.save(PAGE, 4, "article");
      client.getDraft.mockResolvedValueOnce({
        ...DRAFT,
        revision: baseRevision,
        pageType: "blank",
      });
      await expect(store.save(PAGE, 5, "article")).resolves.toEqual({
        status: "failed",
      });
      client.getDraft.mockResolvedValue({
        ...DRAFT,
        revision: 6,
        pageType: "article",
      });
      await expect(store.save(PAGE, 5, "article")).resolves.toEqual({
        status: "saved",
        revision: 6,
      });
      await expect(store.save(PAGE, 6, "article")).resolves.toEqual({
        status: "saved",
        revision: 7,
      });
      expect(
        client.saveDraft.mock.calls.slice(1).map(([request]) => {
          return Object.hasOwn(request, "pageType");
        }),
      ).toEqual([false, false, false]);
    },
  );

  it("keeps a desktop commit as evidence until the opening account returns", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    client.saveDraft
      .mockResolvedValueOnce({ status: "saved-awaiting-account", revision: 5 })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined);
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "failed",
    });
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(client.saveDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({
        expectedRevision: 5,
        pageType: "donor_report",
      }),
    );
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

    const requests = client.saveDraft.mock.calls.map(([request]) => {
      return request;
    });
    expect(requests[0]).not.toHaveProperty("pageType");
    expect(requests[1]).toHaveProperty("pageType", "article");
    expect(requests[2]).not.toHaveProperty("pageType");
    expect(requests[3]).toHaveProperty("pageType", "dashboard");
  });
});
