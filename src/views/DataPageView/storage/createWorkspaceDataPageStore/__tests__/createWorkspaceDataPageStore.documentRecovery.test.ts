/** Covers recovery of draft edits across revisions and accounts. */
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  ACCOUNT_ID,
  DATA_PAGE_ID,
  DRAFT,
  PAGE,
  setUpWorkspaceStore,
} from "./createWorkspaceDataPageStore.fixtures";
import type { User } from "$/models/User/User";

describe("createWorkspaceDataPageStore", () => {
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
    expect(await store.save(PAGE, 4, "blank")).toEqual({
      status: "saved",
      revision: 5,
    });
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
      await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
        status: "failed",
      });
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

      await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
        status: "failed",
      });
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
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "failed",
    });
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
      await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
        status: "failed",
      });
    },
  );
});
