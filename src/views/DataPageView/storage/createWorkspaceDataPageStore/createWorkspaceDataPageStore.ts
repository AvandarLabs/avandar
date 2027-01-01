import { hashKey } from "@tanstack/react-query";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { LocalDraftCache } from "@/clients/dataPages/drafts/LocalDraftCache";
import { OfflineDraftRevisions } from "@/clients/dataPages/drafts/OfflineDraftRevisions/OfflineDraftRevisions";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { Logger } from "@/utils/Logger";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import { OfflineDraftUnavailableError } from "@/views/DataPageView/storage/OfflineDraftUnavailableError";
import { createSaveDraft, recordUnconfirmedSave } from "./createSaveDraft";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  AccountFailure,
  DraftSaveAttempt,
  DraftStoreAccount,
  DraftStoreResources,
  PendingSave,
  WorkspaceDataPageStoreOptions,
} from "./WorkspaceDataPageStore.types";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { QueryClient } from "@tanstack/react-query";

function _makePendingSave(revision: number): PendingSave {
  return {
    editorRevision: revision,
    expectedRevision: revision,
    unconfirmed: new Map(),
  };
}

function _trackAccount(
  options: Readonly<{
    accountId: User.Id;
    getCurrentAccountId: NonNullable<
      WorkspaceDataPageStoreOptions["getCurrentAccountId"]
    >;
  }>,
): DraftStoreAccount {
  const { accountId, getCurrentAccountId } = options;
  // Until a save succeeds the saver keeps sending its original revision.
  // Only unanswered writes against the current base can explain its successor.
  let pending: PendingSave | undefined;
  const getPending = (revision: number): PendingSave => {
    if (pending?.editorRevision !== revision) {
      pending = _makePendingSave(revision);
    }
    return pending;
  };
  let expired = false;
  let accountUnavailable = false;
  const getAccountFailure = async (): Promise<AccountFailure | undefined> => {
    if (!expired) {
      // A session lookup can fail offline. Only a known switch is permanent.
      const current = await getCurrentAccountId().catch(() => {
        return undefined;
      });
      accountUnavailable = current === undefined;
      if (current !== undefined && current !== accountId) {
        expired = true;
        pending = undefined;
      }
    }
    if (expired) {
      return { status: "stale" } as const;
    }
    return accountUnavailable ? ({ status: "failed" } as const) : undefined;
  };
  return {
    getPending,
    getAccountFailure,
    clearPending: () => {
      pending = undefined;
    },
    canHandOff: () => {
      return !expired && !accountUnavailable;
    },
  };
}

function _refreshPageLists(
  options: Readonly<{
    queryClient: QueryClient;
    workspaceId: Workspace.Id;
  }>,
): void {
  const { queryClient, workspaceId } = options;
  void queryClient.invalidateQueries({
    queryKey: DataPageClient.QueryKeys.getAll(),
  });
  void queryClient.invalidateQueries({
    queryKey: dataPageDraftKeys.summaries(workspaceId),
  });
}

function _cleanUnusedPictures(options: {
  resources: Readonly<DraftStoreResources>;
  draft: DataPageDraft;
}): void {
  const {
    resources: { dataPageId, accountId },
    draft,
  } = options;
  void DataPagePictureClient.deleteUnused({
    dataPageId,
    expectedAccountId: accountId,
    storedText: JSON.stringify(draft.document),
    revision: draft.revision,
    draftUpdatedAt: draft.updatedAt,
  }).catch((error: unknown) => {
    Logger.warn("Unused data page pictures could not be deleted", {
      dataPageId,
      error,
    });
  });
}

function _getPreferredDraft(
  resources: Readonly<Pick<DraftStoreResources, "accountId" | "client" | "dataPageId">>,
): Promise<DataPageDraft | undefined> {
  const { accountId, client, dataPageId } = resources;
  return client.getDraft({
    dataPageId,
    expectedAccountId: accountId,
    includePageType: true,
  });
}

async function _loadDraft(
  options: Readonly<{
    resources: Readonly<DraftStoreResources>;
    desktop: boolean;
  }>,
): ReturnType<DataPageStore["load"]> {
  const { resources, desktop } = options;
  const { client, dataPageId, account, accountId, getPageType } = resources;
  const { getAccountFailure } = account;
  if (await getAccountFailure()) {
    throw new Error("The page's account is no longer signed in");
  }
  let draft: DataPageDraft | undefined;
  let cachedPageType: DataPageType | undefined;
  try {
    draft = await _getPreferredDraft(resources);
  } catch (error) {
    if (await getAccountFailure()) {
      throw new Error("The page's account is no longer signed in");
    }
    if (!(error instanceof TypeError)) {
      throw error;
    }
    // Workbox can still have a cached draft under the earlier projection.
    try {
      [draft, cachedPageType] = await Promise.all([
        client.getDraft({ dataPageId, expectedAccountId: accountId }),
        getPageType(),
      ]);
    } catch (fallbackError) {
      if (
        !desktop &&
        fallbackError instanceof TypeError &&
        (await OfflineDraftRevisions.get({ accountId, dataPageId })) > 0
      ) {
        throw new OfflineDraftUnavailableError();
      }
      throw fallbackError;
    }
  }
  const minimumRevision = desktop
    ? 0
    : await OfflineDraftRevisions.get({ accountId, dataPageId });
  if (await getAccountFailure()) {
    throw new Error("The page's account is no longer signed in");
  }
  if (draft !== undefined && draft.revision < minimumRevision) {
    throw new OfflineDraftUnavailableError();
  }
  return _interpretDraft({ draft, resources, cachedPageType });
}

function _interpretDraft(options: {
  draft: DataPageDraft | undefined;
  resources: Readonly<DraftStoreResources>;
  cachedPageType: DataPageType | undefined;
}): Awaited<ReturnType<DataPageStore["load"]>> {
  const { draft, resources, cachedPageType } = options;
  const { typeState } = resources;
  if (draft === undefined) {
    throw new Error("The page has no readable draft");
  }
  const pageType = draft.pageType ?? cachedPageType;
  if (pageType === undefined) {
    throw new Error("The page has no readable metadata");
  }
  typeState.lastSent = pageType;
  typeState.base = { revision: draft.revision, pageType: draft.pageType };
  const parsedDraft = DataPageDocument.fromJson(draft.document, {
    isGadgetReadable,
  });
  if (parsedDraft.status === "ready") {
    _cleanUnusedPictures({ resources, draft });
  }
  return {
    ...parsedDraft,
    revision: draft.revision,
    pageType,
  };
}

function _trackClosingReply(options: {
  attempt: PendingSave;
  closingReply: Promise<number | undefined> | undefined;
  expectedRevision: number;
  sent: DraftSaveAttempt;
}): void {
  const { attempt, closingReply, expectedRevision, sent } = options;
  attempt.closingReply = closingReply?.then((savedRevision) => {
    if (
      savedRevision === expectedRevision + 1 &&
      attempt.expectedRevision === expectedRevision
    ) {
      // Only the matching pending save can consume this acknowledgment.
      attempt.acknowledged = { ...sent, revision: savedRevision };
    }
  });
}

function _handoffDraft(
  options: Readonly<{
    resources: Readonly<DraftStoreResources>;
    document: DataPageDocument.T;
    revision: number;
    pageType: DataPageType;
  }>,
): boolean {
  const { resources, document, revision, pageType } = options;
  const { account, accountId, client, dataPageId, typeState } = resources;
  if (!account.canHandOff()) {
    return false;
  }
  const attempt = account.getPending(revision);
  if (attempt.acknowledged !== undefined) {
    return false;
  }
  const { expectedRevision } = attempt;
  const requestedType = pageType === typeState.lastSent ? undefined : pageType;
  const base = typeState.base;
  const sent: DraftSaveAttempt = {
    documentHash: hashKey([DataPageDocument.toJson(document)]),
    selectedType: pageType,
    requestedType,
    baseType: base?.revision === expectedRevision ? base.pageType : undefined,
  };
  let closingReply: Promise<number | undefined> | undefined;
  const handedOver = client.saveDraftWhileClosing({
    onHandoff: (reply) => {
      closingReply = reply;
    },
    dataPageId,
    document,
    expectedRevision,
    expectedAccountId: accountId,
    ...(requestedType === undefined ? {} : { pageType: requestedType }),
  });
  if (handedOver) {
    recordUnconfirmedSave({ attempt, sent });
    _trackClosingReply({ attempt, closingReply, expectedRevision, sent });
  }
  return handedOver;
}

function _trackOfflineCopy(
  options: Readonly<{
    resources: Readonly<DraftStoreResources>;
    queryClient: QueryClient;
    workspaceId: Workspace.Id;
  }>,
): Pick<
  DataPageStore,
  "save" | "refreshOfflineCopy" | "refreshOfflineCopyWhileClosing"
> {
  const { resources, queryClient, workspaceId } = options;
  const { account, accountId, client, dataPageId } = resources;
  const save = createSaveDraft(resources);
  let savedRevision = 0;
  let requestedRevision = 0;
  return {
    save: async (document, revision, pageType) => {
      const result = await save(document, revision, pageType);
      if (result.status === "saved") {
        savedRevision = Math.max(savedRevision, result.revision);
        const recorded = OfflineDraftRevisions.record({
          accountId,
          dataPageId,
          revision: result.revision,
        });
        LocalDraftCache.invalidate(
          queryClient,
          LocalDraftCache.queryKey(workspaceId, accountId),
        );
        await recorded;
        LocalDraftCache.announceSave({ accountId, dataPageId });
      }
      return result;
    },
    refreshOfflineCopy: async () => {
      if (
        savedRevision <= requestedRevision ||
        (await account.getAccountFailure())
      ) {
        return;
      }
      // Pagehide can send this read while the in-app account check is pending.
      const revision = savedRevision;
      if (revision <= requestedRevision) {
        return;
      }
      requestedRevision = revision;
      try {
        const draft = await _getPreferredDraft(resources);
        if (draft === undefined || draft.revision < revision) {
          // A successful GET can still have returned the old offline copy.
          Logger.warn("The offline data page copy is older than the confirmed save", {
            dataPageId,
            revision,
          });
        }
      } catch (error) {
        Logger.warn("The offline data page copy could not be refreshed", {
          dataPageId,
          error,
        });
      }
    },
    refreshOfflineCopyWhileClosing: () => {
      const revision = savedRevision;
      if (
        revision > requestedRevision &&
        account.canHandOff() &&
        client.refreshDraftWhileClosing?.({
          dataPageId,
          expectedAccountId: accountId,
        })
      ) {
        requestedRevision = revision;
      }
    },
  };
}

/**
 * Keeps one workspace editor's draft under the account that opened it.
 * Unanswered saves are reconciled before a newer revision stops the editor.
 */
export function createWorkspaceDataPageStore(
  options: Readonly<WorkspaceDataPageStoreOptions>,
): DataPageStore {
  const {
    dataPageId,
    workspaceId,
    accountId,
    queryClient,
    client = DataPageDraftClient,
    getPageType = async () => {
      return (await DataPageClient.getById({ id: dataPageId }))?.pageType;
    },
    getCurrentAccountId = async () => {
      return (await AuthClient.getCurrentSession())?.user.id as
        | User.Id
        | undefined;
    },
  } = options;
  const account = _trackAccount({ accountId, getCurrentAccountId });
  const resources: DraftStoreResources = {
    account,
    accountId,
    client,
    dataPageId,
    getPageType,
    typeState: { lastSent: "blank" },
    refreshLists: () => {
      _refreshPageLists({ queryClient, workspaceId });
    },
  };
  const desktop = isDesktop();
  return {
    requiresClosingSaveConfirmation: !desktop,
    load: () => {
      return _loadDraft({ resources, desktop });
    },
    ...(desktop
      ? { save: createSaveDraft(resources) }
      : _trackOfflineCopy({ resources, queryClient, workspaceId })),
    saveWhileClosing: (document, revision, pageType) => {
      return _handoffDraft({ resources, document, revision, pageType });
    },
  };
}
