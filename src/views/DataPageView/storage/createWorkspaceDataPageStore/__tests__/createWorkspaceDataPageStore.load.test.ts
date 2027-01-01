/** Covers draft loading and the stored revision used for picture cleanup. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import {
  ACCOUNT_ID,
  DATA_PAGE_ID,
  DRAFT,
  PAGE,
  setUpWorkspaceStore,
} from "./createWorkspaceDataPageStore.fixtures";
import type { User } from "$/models/User/User";

vi.mock(
  "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient",
  () => {
    return { DataPagePictureClient: { deleteUnused: vi.fn() } };
  },
);

describe("createWorkspaceDataPageStore", () => {
  beforeEach(() => {
    vi.mocked(DataPagePictureClient.deleteUnused)
      .mockReset()
      .mockResolvedValue(undefined);
  });

  it("loads the type paired with the draft revision ahead of stale page metadata", async () => {
    const { store, client, getPageType } = setUpWorkspaceStore();
    client.getDraft.mockResolvedValueOnce({
      ...DRAFT,
      revision: 5,
      pageType: "article",
    });
    await expect(store.load()).resolves.toMatchObject({
      revision: 5,
      pageType: "article",
    });
    expect(client.getDraft).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      expectedAccountId: ACCOUNT_ID,
      includePageType: true,
    });
    expect(getPageType).not.toHaveBeenCalled();
  });

  it("opens a previously cached plain draft when the paired read is offline", async () => {
    const { store, client, getPageType } = setUpWorkspaceStore();
    client.getDraft.mockImplementation(async ({ includePageType }) => {
      if (includePageType) {
        throw new TypeError("Failed to fetch");
      }
      return { ...DRAFT, pageType: undefined };
    });
    getPageType.mockResolvedValue("dashboard");
    await expect(store.load()).resolves.toMatchObject({
      revision: 4,
      pageType: "dashboard",
    });
    expect(client.getDraft).toHaveBeenCalledTimes(2);
    expect(client.getDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      expectedAccountId: ACCOUNT_ID,
    });
  });

  it("does not fall back to a cached plain draft after a denied paired read", async () => {
    const { store, client, getPageType } = setUpWorkspaceStore();
    const denial = { code: "42501", message: "Draft access denied" };
    client.getDraft.mockRejectedValueOnce(denial);
    await expect(store.load()).rejects.toEqual(denial);
    expect(client.getDraft).toHaveBeenCalledOnce();
    expect(getPageType).not.toHaveBeenCalled();
  });

  it("does not fall back when the account changes during an unavailable paired read", async () => {
    const { store, client, getCurrentAccountId, getPageType } =
      setUpWorkspaceStore();
    client.getDraft.mockImplementationOnce(async () => {
      getCurrentAccountId.mockResolvedValue("account-b" as User.Id);
      throw new TypeError("Failed to fetch");
    });
    await expect(store.load()).rejects.toThrow("account");
    expect(client.getDraft).toHaveBeenCalledOnce();
    expect(getPageType).not.toHaveBeenCalled();
  });

  it("loads the draft directly without retaining a page-only query cache", async () => {
    const { store, queryClient, client } = setUpWorkspaceStore();
    client.getDraft.mockResolvedValueOnce({ ...DRAFT, pageType: "dashboard" });
    queryClient.setQueryData(dataPageDraftKeys.draft(DATA_PAGE_ID), {
      ...DRAFT,
      revision: 99,
    });
    await expect(store.load()).resolves.toMatchObject({
      status: "ready",
      document: PAGE,
      revision: 4,
      pageType: "dashboard",
    });
    expect(
      queryClient.getQueryData(dataPageDraftKeys.draft(DATA_PAGE_ID)),
    ).toEqual({ ...DRAFT, revision: 99 });
  });

  it("starts picture cleanup with the stored JSON of a ready draft", async () => {
    const { store, client } = setUpWorkspaceStore();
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
      const { store, client } = setUpWorkspaceStore();
      client.getDraft.mockResolvedValueOnce({ ...DRAFT, document });

      await expect(store.load()).resolves.toMatchObject({ status });

      expect(DataPagePictureClient.deleteUnused).not.toHaveBeenCalled();
    },
  );

  it("returns a ready draft even when background picture cleanup rejects", async () => {
    const { store } = setUpWorkspaceStore();
    const cleanup = Promise.withResolvers<void>();
    vi.mocked(DataPagePictureClient.deleteUnused).mockReturnValueOnce(
      cleanup.promise,
    );

    await expect(store.load()).resolves.toMatchObject({ status: "ready" });
    expect(DataPagePictureClient.deleteUnused).toHaveBeenCalledOnce();

    cleanup.reject(new Error("Storage unavailable"));
  });

  it("rejects a missing draft", async () => {
    const { store, client, getPageType } = setUpWorkspaceStore();
    client.getDraft.mockResolvedValueOnce(undefined);
    await expect(store.load()).rejects.toThrow();
    expect(client.getDraft).toHaveBeenCalledOnce();
    expect(getPageType).not.toHaveBeenCalled();
  });

  it("does not return a draft when the account changes while loading", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    client.getDraft.mockImplementationOnce(async () => {
      getCurrentAccountId.mockResolvedValue("account-b" as User.Id);
      return DRAFT;
    });
    await expect(store.load()).rejects.toThrow("account");
    expect(DataPagePictureClient.deleteUnused).not.toHaveBeenCalled();
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(false);
  });
});
