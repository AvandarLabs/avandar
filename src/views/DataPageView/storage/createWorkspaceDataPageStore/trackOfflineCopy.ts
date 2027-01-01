import { LocalDraftCache } from "@/clients/dataPages/drafts/LocalDraftCache";
import { OfflineDraftRevisions } from "@/clients/dataPages/drafts/OfflineDraftRevisions/OfflineDraftRevisions";
import { Logger } from "@/utils/Logger";
import { createSaveDraft } from "./createSaveDraft";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DraftStoreResources } from "./WorkspaceDataPageStore.types";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { QueryClient } from "@tanstack/react-query";

type RecordOfflineRevisionOptions = {
  accountId: User.Id;
  dataPageId: DataPage.Id;
  workspaceId: Workspace.Id;
  queryClient: QueryClient;
  revision: number;
};

async function _recordOfflineRevision({
  accountId,
  dataPageId,
  workspaceId,
  queryClient,
  revision,
}: Readonly<RecordOfflineRevisionOptions>): Promise<void> {
  const recorded = OfflineDraftRevisions.record({
    accountId,
    dataPageId,
    revision: revision,
  });
  LocalDraftCache.invalidate({
    queryClient,
    queryKey: LocalDraftCache.queryKey({ workspaceId, accountId }),
  });
  await recorded;
  LocalDraftCache.announceSave({ accountId, dataPageId });
}

async function _refreshOfflineDraft({
  getPreferredDraft,
  dataPageId,
  revision,
}: Readonly<{
  getPreferredDraft: () => Promise<DataPageDraft | undefined>;
  dataPageId: DataPage.Id;
  revision: number;
}>): Promise<void> {
  try {
    const draft = await getPreferredDraft();
    if (draft === undefined || draft.revision < revision) {
      // A successful GET can still have returned the old offline copy.
      Logger.warn(
        "The offline data page copy is older than the confirmed save",
        {
          dataPageId,
          revision,
        },
      );
    }
  } catch (error) {
    Logger.warn("The offline data page copy could not be refreshed", {
      dataPageId,
      error,
    });
  }
}

type OfflineRevisionState = { saved: number; requested: number };

async function _refreshSavedRevision({
  getPreferredDraft,
  resources,
  revisions,
}: Readonly<{
  getPreferredDraft: () => Promise<DataPageDraft | undefined>;
  resources: Readonly<DraftStoreResources>;
  revisions: OfflineRevisionState;
}>): Promise<void> {
  const { account, dataPageId } = resources;
  if (
    revisions.saved <= revisions.requested ||
    (await account.getAccountFailure())
  ) {
    return;
  }
  // Pagehide can send this read while the in-app account check is pending.
  const revision = revisions.saved;
  if (revision <= revisions.requested) {
    return;
  }
  revisions.requested = revision;
  await _refreshOfflineDraft({ getPreferredDraft, dataPageId, revision });
}

function _refreshBeforeClosing({
  resources,
  revisions,
}: Readonly<{
  resources: Readonly<DraftStoreResources>;
  revisions: OfflineRevisionState;
}>): void {
  const { account, accountId, client, dataPageId } = resources;
  const revision = revisions.saved;
  if (
    revision > revisions.requested &&
    account.canHandOff() &&
    client.refreshDraftWhileClosing?.({
      dataPageId,
      expectedAccountId: accountId,
    })
  ) {
    revisions.requested = revision;
  }
}

/** Tracks saved web revisions and their offline cache copies. */
export function trackOfflineCopy(
  options: Readonly<{
    resources: Readonly<DraftStoreResources>;
    queryClient: QueryClient;
    workspaceId: Workspace.Id;
    getPreferredDraft: () => Promise<DataPageDraft | undefined>;
  }>,
): Pick<
  DataPageStore,
  "save" | "refreshOfflineCopy" | "refreshOfflineCopyWhileClosing"
> {
  const { resources, queryClient, workspaceId, getPreferredDraft } = options;
  const { accountId, dataPageId } = resources;
  const save = createSaveDraft(resources);
  const revisions: OfflineRevisionState = { saved: 0, requested: 0 };
  return {
    save: async (document, revision, pageType) => {
      const result = await save(document, revision, pageType);
      if (result.status === "saved") {
        revisions.saved = Math.max(revisions.saved, result.revision);
        await _recordOfflineRevision({
          accountId,
          dataPageId,
          workspaceId,
          queryClient,
          revision: result.revision,
        });
      }
      return result;
    },
    refreshOfflineCopy: () => {
      return _refreshSavedRevision({
        getPreferredDraft,
        resources,
        revisions,
      });
    },
    refreshOfflineCopyWhileClosing: () => {
      _refreshBeforeClosing({ resources, revisions });
    },
  };
}
