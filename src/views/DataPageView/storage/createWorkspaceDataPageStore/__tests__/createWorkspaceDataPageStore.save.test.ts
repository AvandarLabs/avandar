/** Covers draft saves, conflict recovery, closing handoff and account changes. */
import { describe, expect, it } from "vitest";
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
      const result = await store.save(PAGE, 4);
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
    await expect(store.save(PAGE, 4)).resolves.toEqual({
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
    client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await store.save(PAGE, 4)).toEqual({ status: "failed" });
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
    expect(await store.save(PAGE, 4)).toEqual({ status: "saved", revision: 5 });
    expect(client.saveDraft).toHaveBeenCalledTimes(2);
  });

  it("saves newer typing from the revision whose answer was lost", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await store.save(PAGE, 4);
    client.saveDraft
      .mockResolvedValueOnce({ status: "stale" })
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    const changed = { ...PAGE, header: { title: "More cases" } };
    await expect(store.save(changed, 4)).resolves.toEqual({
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
      client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
      client.getDraft.mockResolvedValueOnce({
        ...DRAFT,
        revision: 5,
        updatedBy,
      });
      client.saveDraft
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 6 });

      const changed = { ...PAGE, header: { title: "More cases" } };
      await expect(store.save(changed, 4)).resolves.toMatchObject({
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

      await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
      await expect(store.save(changed, 4)).resolves.toEqual({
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
      await expect(store.save(changed, 4)).resolves.toEqual(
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
    client.saveDraft.mockResolvedValue({ status: "stale" });
    client.getDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4)).resolves.toMatchObject({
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
      client.saveDraft.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      await store.save(PAGE, 4);
      client.saveDraft.mockResolvedValueOnce({ status: "stale" });
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, ...stored });
      await expect(store.save(PAGE, 4)).resolves.toMatchObject({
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
      await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
    },
  );

  it("recognizes a closing handoff when the restored tab checks its revision", async () => {
    const { store, client } = setUpWorkspaceStore();
    expect(store.saveWhileClosing?.(PAGE, 4)).toBe(true);
    expect(client.saveDraftWhileClosing).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 4,
      expectedAccountId: ACCOUNT_ID,
    });
    client.saveDraft.mockResolvedValueOnce({ status: "stale" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4)).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
  });

  it("does not claim another save when the closing handoff was refused", async () => {
    const { store, client } = setUpWorkspaceStore();
    client.saveDraftWhileClosing.mockReturnValueOnce(false);
    expect(store.saveWhileClosing?.(PAGE, 4)).toBe(false);
    client.saveDraft.mockResolvedValueOnce({ status: "stale" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4)).resolves.toMatchObject({
      status: "stale",
    });
  });

  it("expires an old store before any ordinary save or later handoff", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId.mockResolvedValue("account-b" as User.Id);
    await expect(store.save(PAGE, 4)).resolves.toMatchObject({
      status: "stale",
    });
    getCurrentAccountId.mockResolvedValue(ACCOUNT_ID);
    await expect(store.save(PAGE, 4)).resolves.toMatchObject({
      status: "stale",
    });
    expect(store.saveWhileClosing?.(PAGE, 4)).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();
  });

  it("waits for the same account to return before sending a save", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId.mockResolvedValueOnce(undefined);
    await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
    expect(store.saveWhileClosing?.(PAGE, 4)).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();

    await expect(store.save(PAGE, 4)).resolves.toEqual({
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
    await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
    client.saveDraft.mockResolvedValueOnce({ status: "stale" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4)).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
  });

  it("expires permanently when a different account follows a missing session", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce("account-b" as User.Id);
    await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
    await expect(store.save(PAGE, 4)).resolves.toMatchObject({
      status: "stale",
    });
    await expect(store.save(PAGE, 4)).resolves.toMatchObject({
      status: "stale",
    });
    expect(store.saveWhileClosing?.(PAGE, 4)).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();
  });
});
