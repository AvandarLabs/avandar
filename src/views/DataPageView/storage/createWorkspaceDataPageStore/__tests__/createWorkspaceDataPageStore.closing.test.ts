import { describe, expect, it, vi } from "vitest";
import { OfflineDraftRevisions } from "@/clients/dataPages/drafts/OfflineDraftRevisions/OfflineDraftRevisions";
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
  it("waits for the revision record before reporting a confirmed save", async () => {
    const { store } = setUpWorkspaceStore();
    const recording = Promise.withResolvers<void>();
    const commit = Promise.withResolvers<void>();
    const record = OfflineDraftRevisions.record;
    const delayedRecord = vi
      .spyOn(OfflineDraftRevisions, "record")
      .mockImplementationOnce(async (options) => {
        recording.resolve();
        await commit.promise;
        await record(options);
      });
    const saved = vi.fn();
    const save = store.save(PAGE, 4, "blank").then(saved);
    try {
      await recording.promise;
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      expect(saved).not.toHaveBeenCalled();
    } finally {
      commit.resolve();
      await save;
      delayedRecord.mockRestore();
    }
    expect(saved).toHaveBeenCalledExactlyOnceWith({
      status: "saved",
      revision: 5,
    });
  });

  it("invalidates a previously visited list's local draft scan for the saving account", async () => {
    const { store, queryClient } = setUpWorkspaceStore();
    const key = ["local-drafts", WORKSPACE_ID, ACCOUNT_ID];
    const other = ["local-drafts", WORKSPACE_ID, "account-b"];
    queryClient.setQueryData(key, new Map([[DATA_PAGE_ID, DRAFT.document]]));
    queryClient.setQueryData(other, new Map([[DATA_PAGE_ID, DRAFT.document]]));

    await store.save(PAGE, 4, "blank");

    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
  });

  it("only rereads the preferred draft on close after a confirmed save", async () => {
    const { store, client } = setUpWorkspaceStore();
    await store.load();
    await store.refreshOfflineCopy?.();
    expect(client.getDraft).toHaveBeenCalledOnce();

    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.getDraft).toHaveBeenCalledOnce();
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await store.refreshOfflineCopy?.();
    expect(client.getDraft).toHaveBeenCalledTimes(2);
    expect(client.getDraft.mock.calls[1]).toEqual(
      client.getDraft.mock.calls[0],
    );
  });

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
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "stale",
    });
    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "stale",
    });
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
      client.getDraft.mockResolvedValue({
        ...DRAFT,
        revision: 6,
        pageType: "donor_report",
      });
      client.saveDraft
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 7 });
      const retry = store.save(PAGE, 5, "article");
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(retry).resolves.toEqual({
        status: "saved",
        revision: 6,
      });
      await expect(store.save(PAGE, 6, "article")).resolves.toEqual({
        status: "saved",
        revision: 7,
      });
      expect(client.saveDraft).toHaveBeenCalledTimes(3);
      expect(client.saveDraft.mock.lastCall?.[0]).not.toHaveProperty(
        "pageType",
      );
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
});
