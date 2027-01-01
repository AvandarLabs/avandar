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

  it("loads the draft directly without retaining a page-only query cache", async () => {
    const { store, queryClient, getPageType } = setUpWorkspaceStore();
    getPageType.mockResolvedValueOnce("dashboard");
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
    const { store, client } = setUpWorkspaceStore();
    client.getDraft.mockResolvedValueOnce(undefined);
    await expect(store.load()).rejects.toThrow();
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
