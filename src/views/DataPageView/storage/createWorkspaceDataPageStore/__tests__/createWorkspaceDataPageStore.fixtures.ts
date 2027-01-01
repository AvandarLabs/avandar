/** Common drafts and client responses for workspace store tests. */
import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createWorkspaceDataPageStore } from "../createWorkspaceDataPageStore";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import type { DataPageDraftClientApi } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type { Mock } from "vitest";

/** ID of the draft loaded and saved by the workspace store tests. */
export const DATA_PAGE_ID =
  "34000000-0000-4000-8000-000000000001" as DataPage.Id;
/** Workspace used for the draft summary cache. */
export const WORKSPACE_ID =
  "34000000-0000-4000-8000-000000000002" as Workspace.Id;
/** Author whose session opened the workspace store. */
export const ACCOUNT_ID = "34000000-0000-4000-8000-000000000003" as User.Id;
/** Editable page document used for draft writes. */
export const PAGE = {
  ...DataPageDocument.makeEmpty(),
  /** Title used to distinguish this draft from a conflicting edit. */
  header: { title: "Cases" },
};
/** Stored draft returned by the default read double. */
export const DRAFT: DataPageDraft = {
  dataPageId: DATA_PAGE_ID,
  document: DataPageDocument.toJson(PAGE),
  revision: 4,
  updatedAt: "2026-12-30T00:00:00Z",
  updatedBy: ACCOUNT_ID,
  pageType: "blank",
};

type DraftClientMocks = {
  getDraft: Mock<DataPageDraftClientApi["getDraft"]>;
  saveDraft: Mock<DataPageDraftClientApi["saveDraft"]>;
  saveDraftWhileClosing: Mock<DataPageDraftClientApi["saveDraftWhileClosing"]>;
};

type SetUpWorkspaceStoreResult = {
  client: DraftClientMocks;
  store: ReturnType<typeof createWorkspaceDataPageStore>;
  queryClient: QueryClient;
  getCurrentAccountId: Mock<() => Promise<User.Id | undefined>>;
  getPageType: Mock<() => Promise<DataPageType>>;
};

/** Creates a store with a fresh query cache and draft client doubles. */
export function setUpWorkspaceStore(): SetUpWorkspaceStoreResult {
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
  const getPageType = vi
    .fn<() => Promise<DataPageType>>()
    .mockResolvedValue("blank");
  const store = createWorkspaceDataPageStore({
    dataPageId: DATA_PAGE_ID,
    workspaceId: WORKSPACE_ID,
    accountId: ACCOUNT_ID,
    queryClient,
    client,
    getCurrentAccountId,
    getPageType,
  });
  return { client, store, queryClient, getCurrentAccountId, getPageType };
}
