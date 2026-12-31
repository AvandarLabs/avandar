/** Covers workspace draft loading, saving and account changes. */
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { createWorkspaceDataPageStore } from "./createWorkspaceDataPageStore";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import type { DataPageDraftClientApi } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";

vi.mock(
  "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient",
  () => {
    return { DataPagePictureClient: { deleteUnused: vi.fn() } };
  },
);

const DATA_PAGE_ID = "34000000-0000-4000-8000-000000000001" as DataPage.Id;
const WORKSPACE_ID = "34000000-0000-4000-8000-000000000002" as Workspace.Id;
const ACCOUNT_ID = "34000000-0000-4000-8000-000000000003" as User.Id;
const PAGE = { ...DataPageDocument.makeEmpty(), header: { title: "Cases" } };
const DRAFT: DataPageDraft = {
  dataPageId: DATA_PAGE_ID,
  document: DataPageDocument.toJson(PAGE),
  revision: 4,
  updatedAt: "2026-12-30T00:00:00Z",
  updatedBy: ACCOUNT_ID,
};

function _setUp() {
  const client = {
    getDraft: vi
      .fn<DataPageDraftClientApi["getDraft"]>()
      .mockResolvedValue(DRAFT),
    saveDraft: vi
      .fn<DataPageDraftClientApi["saveDraft"]>()
      .mockResolvedValue({ status: "saved", revision: 5 }),
    saveDraftWhileClosing: vi
      .fn<DataPageDraftClientApi["saveDraftWhileClosing"]>()
      .mockReturnValue(true),
  };
  const queryClient = new QueryClient();
  const getCurrentAccountId = vi
    .fn<() => Promise<User.Id | undefined>>()
    .mockResolvedValue(ACCOUNT_ID);
  const store = createWorkspaceDataPageStore({
    dataPageId: DATA_PAGE_ID,
    workspaceId: WORKSPACE_ID,
    accountId: ACCOUNT_ID,
    queryClient,
    client,
    getCurrentAccountId,
  });
  return { client, store, queryClient, getCurrentAccountId };
}

describe("createWorkspaceDataPageStore", () => {
  beforeEach(() => {
    vi.mocked(DataPagePictureClient.deleteUnused)
      .mockReset()
      .mockResolvedValue(undefined);
  });

  it.each([ACCOUNT_ID, "another-account" as User.Id, undefined])(
    "returns the author of the conflicting revision: %s",
    async (updatedBy) => {
      const { store, client } = _setUp();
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

  it("loads the draft directly without retaining a page-only query cache", async () => {
    const { store, queryClient } = _setUp();
    queryClient.setQueryData(dataPageDraftKeys.draft(DATA_PAGE_ID), {
      ...DRAFT,
      revision: 99,
    });
    await expect(store.load()).resolves.toMatchObject({
      status: "ready",
      document: PAGE,
      revision: 4,
    });
    expect(
      queryClient.getQueryData(dataPageDraftKeys.draft(DATA_PAGE_ID)),
    ).toEqual({ ...DRAFT, revision: 99 });
  });

  it("starts picture cleanup with the stored JSON of a ready draft", async () => {
    const { store, client } = _setUp();
    const document = DataPageDocument.toJson({
      ...PAGE,
      blocks: [
        {
          type: "unknown",
          raw: {
            type: "future",
            picture: "34000000-0000-4000-8000-000000000004.jpg",
          },
        },
      ],
    });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, document });

    await expect(store.load()).resolves.toMatchObject({ status: "ready" });

    expect(DataPagePictureClient.deleteUnused).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      expectedAccountId: ACCOUNT_ID,
      storedText: JSON.stringify(document),
      revision: DRAFT.revision,
      draftUpdatedAt: DRAFT.updatedAt,
    });
  });

  it.each([
    { status: "newer", document: { version: DataPageDocument.VERSION + 1 } },
    { status: "invalid", document: { version: DataPageDocument.VERSION } },
  ])(
    "skips picture cleanup when the draft is $status",
    async ({ status, document }) => {
      const { store, client } = _setUp();
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, document });

      await expect(store.load()).resolves.toMatchObject({ status });

      expect(DataPagePictureClient.deleteUnused).not.toHaveBeenCalled();
    },
  );

  it("returns a ready draft even when background picture cleanup rejects", async () => {
    const { store } = _setUp();
    const cleanup = Promise.withResolvers<void>();
    vi.mocked(DataPagePictureClient.deleteUnused).mockReturnValueOnce(
      cleanup.promise,
    );

    await expect(store.load()).resolves.toMatchObject({ status: "ready" });
    expect(DataPagePictureClient.deleteUnused).toHaveBeenCalledOnce();

    cleanup.reject(new Error("Storage unavailable"));
  });

  it("rejects a missing draft", async () => {
    const { store, client } = _setUp();
    client.getDraft.mockResolvedValueOnce(undefined);
    await expect(store.load()).rejects.toThrow();
  });

  it("invalidates page and account-scoped draft lists after saving", async () => {
    const { store, client, queryClient } = _setUp();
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
    const { store, client } = _setUp();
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
    const { store, client } = _setUp();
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
      const { store, client } = _setUp();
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
      const { store, client } = _setUp();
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
    const { store, client } = _setUp();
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
      const { store, client } = _setUp();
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
      const { store, client } = _setUp();
      client.saveDraft.mockResolvedValueOnce({ status: "stale" });
      client.getDraft.mockResolvedValueOnce(stored);
      await expect(store.save(PAGE, 4)).resolves.toEqual({ status: "failed" });
    },
  );

  it("recognizes a closing handoff when the restored tab checks its revision", async () => {
    const { store, client } = _setUp();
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
    const { store, client } = _setUp();
    client.saveDraftWhileClosing.mockReturnValueOnce(false);
    expect(store.saveWhileClosing?.(PAGE, 4)).toBe(false);
    client.saveDraft.mockResolvedValueOnce({ status: "stale" });
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, revision: 5 });
    await expect(store.save(PAGE, 4)).resolves.toMatchObject({
      status: "stale",
    });
  });

  it("expires an old store before any ordinary save or later handoff", async () => {
    const { store, client, getCurrentAccountId } = _setUp();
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
    const { store, client, getCurrentAccountId } = _setUp();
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
    const { store, client, getCurrentAccountId } = _setUp();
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
    const { store, client, getCurrentAccountId } = _setUp();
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

  it("does not return a draft when the account changes while loading", async () => {
    const { store, client, getCurrentAccountId } = _setUp();
    client.getDraft.mockImplementationOnce(async () => {
      getCurrentAccountId.mockResolvedValue("account-b" as User.Id);
      return DRAFT;
    });
    await expect(store.load()).rejects.toThrow("account");
    expect(DataPagePictureClient.deleteUnused).not.toHaveBeenCalled();
    expect(store.saveWhileClosing?.(PAGE, 4)).toBe(false);
  });
});
