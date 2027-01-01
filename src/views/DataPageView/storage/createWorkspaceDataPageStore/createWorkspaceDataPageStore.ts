import { hashKey } from "@tanstack/react-query";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { isDataPageEditRefusal } from "@/clients/dataPages/drafts/isDataPageEditRefusal";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { Logger } from "@/utils/Logger";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataPageDraft,
  DataPageDraftClientApi,
  SaveDraftResult,
} from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";
import type { QueryClient } from "@tanstack/react-query";

type WorkspaceDataPageStoreOptions = {
  dataPageId: DataPage.Id;
  workspaceId: Workspace.Id;
  /** The authenticated account that opened this editor. */
  accountId: User.Id;
  queryClient: QueryClient;
  client?: Pick<
    DataPageDraftClientApi,
    "getDraft" | "saveDraft" | "saveDraftWhileClosing"
  >;
  getCurrentAccountId?: () => Promise<User.Id | undefined>;
  getPageType?: () => Promise<DataPageType | undefined>;
};

type PendingSave = {
  editorRevision: number;
  expectedRevision: number;
  unconfirmed: Map<string, Set<DataPageType>>;
  acknowledged?: DraftSaveIdentity & { revision: number };
};

type DraftSaveIdentity = { documentHash: string; pageType: DataPageType };

type DraftTypeState = {
  lastSent: DataPageType;
  isLastSentStored: boolean;
};

type AccountFailure = Extract<
  SaveDataPageResult,
  { status: "failed" | "stale" }
>;

type DraftStoreAccount = {
  getPending: (revision: number) => PendingSave;
  getAccountFailure: () => Promise<AccountFailure | undefined>;
  clearPending: () => void;
  canHandOff: () => boolean;
};

type DraftStoreResources = {
  dataPageId: DataPage.Id;
  accountId: User.Id;
  client: NonNullable<WorkspaceDataPageStoreOptions["client"]>;
  account: DraftStoreAccount;
  refreshLists: () => void;
  getPageType: NonNullable<WorkspaceDataPageStoreOptions["getPageType"]>;
  typeState: DraftTypeState;
};

function _makePendingSave(revision: number): PendingSave {
  return {
    editorRevision: revision,
    expectedRevision: revision,
    unconfirmed: new Map(),
  };
}

function _recordUnconfirmedSave(
  attempt: PendingSave,
  sent: Readonly<DraftSaveIdentity>,
  typeState: Readonly<DraftTypeState>,
): void {
  const { documentHash, pageType } = sent;
  // A type-omitting request gives no type evidence if an earlier acknowledgment
  // could have skipped the editor's selected type under a publish claim.
  if (pageType === typeState.lastSent && !typeState.isLastSentStored) {
    return;
  }
  const types = attempt.unconfirmed.get(documentHash) ?? new Set<DataPageType>();
  types.add(pageType);
  attempt.unconfirmed.set(documentHash, types);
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

function _writeDraft(
  options: Readonly<{
    resources: Readonly<DraftStoreResources>;
    document: DataPageDocument.T;
    expectedRevision: number;
    pageType: DataPageType;
  }>,
): Promise<SaveDraftResult | { status: "refused" } | undefined> {
  const { resources, document, expectedRevision, pageType } = options;
  const { dataPageId, client, accountId, typeState } = resources;
  return client
    .saveDraft({
      dataPageId,
      document,
      expectedRevision,
      expectedAccountId: accountId,
      ...(pageType !== typeState.lastSent ? { pageType } : {}),
    })
    .catch((error: unknown) => {
      if (isDataPageEditRefusal(error)) {
        return { status: "refused" } as const;
      }
      Logger.warn("The page could not be saved", { dataPageId, error });
      return undefined;
    });
}

function _createSaveDraft(
  resources: Readonly<DraftStoreResources>,
): DataPageStore["save"] {
  const { account, refreshLists, typeState } = resources;
  const { getPending, getAccountFailure, clearPending } = account;
  const save: DataPageStore["save"] = async (document, revision, pageType) => {
    const beforeWrite = await getAccountFailure();
    if (beforeWrite) {
      return beforeWrite;
    }
    const attempt = getPending(revision);
    // Stored JSON may have the same keys in a different order.
    const sent = {
      documentHash: hashKey([DataPageDocument.toJson(document)]),
      pageType,
    };
    const { acknowledged } = attempt;
    if (acknowledged) {
      // This revision belongs to the account that has just been confirmed.
      typeState.isLastSentStored &&= typeState.lastSent === acknowledged.pageType;
      typeState.lastSent = acknowledged.pageType;
      refreshLists();
      if (acknowledged.documentHash === sent.documentHash && acknowledged.pageType === pageType) {
        clearPending();
        return { status: "saved", revision: acknowledged.revision };
      }
      attempt.expectedRevision = acknowledged.revision;
      attempt.acknowledged = undefined;
      attempt.unconfirmed.clear();
    }
    const { expectedRevision } = attempt;
    const result = await _writeDraft({
      resources,
      document,
      expectedRevision,
      pageType,
    });
    const afterWrite = await getAccountFailure();
    if (afterWrite?.status === "stale") {
      return afterWrite;
    }
    if (result === undefined) {
      _recordUnconfirmedSave(attempt, sent, typeState);
      return { status: "failed" };
    }
    if (afterWrite) {
      if (result.status === "saved" || result.status === "saved-awaiting-account") {
        // A claim can skip the type write despite acknowledging the revision.
        attempt.acknowledged = { ...sent, revision: result.revision };
      }
      return afterWrite;
    }
    if (result.status === "refused") {
      clearPending();
      return result;
    }
    if (result.status === "saved" || result.status === "saved-awaiting-account") {
      // A snapshot transition can save the draft while skipping the type write.
      // Only a later change of type sends it again after this acknowledgment.
      typeState.isLastSentStored &&= typeState.lastSent === pageType;
      typeState.lastSent = pageType;
      clearPending();
      refreshLists();
      return { status: "saved", revision: result.revision };
    }
    return _reconcileDraftSave({
      resources,
      attempt,
      expectedRevision,
      sent,
      retry: () => {
        return save(document, revision, pageType);
      },
    });
  };
  return save;
}

type ReconcileDraftOptions = {
  resources: Readonly<DraftStoreResources>;
  attempt: PendingSave;
  expectedRevision: number;
  sent: DraftSaveIdentity;
  retry: () => Promise<SaveDataPageResult>;
};

async function _reconcileDraftSave(
  options: Readonly<ReconcileDraftOptions>,
): Promise<SaveDataPageResult> {
  const { resources, attempt, expectedRevision, sent, retry } = options;
  const { client, dataPageId, accountId, account, refreshLists, typeState } =
    resources;
  const { getAccountFailure, clearPending } = account;
  const { unconfirmed } = attempt;
  // A single snapshot keeps recovery from comparing a new draft to a cached
  // page row.
  const stored = await client
    .getDraft({
      dataPageId,
      expectedAccountId: accountId,
      includePageType: true,
    })
    .catch((error: unknown) => {
      Logger.warn("The page could not be saved", { dataPageId, error });
      return undefined;
    });
  const afterRead = await getAccountFailure();
  if (afterRead) {
    return afterRead;
  }
  if (stored === undefined || stored.revision <= expectedRevision) {
    // An offline read may only have the older cached draft.
    return { status: "failed" };
  }
  // Another author can save identical content against the same revision.
  if (
    stored.revision !== expectedRevision + 1 ||
    stored.updatedBy !== accountId
  ) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  const storedHash = hashKey([stored.document]);
  const unconfirmedTypes = unconfirmed.get(storedHash);
  if (!unconfirmedTypes) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  const confirmedType = stored.pageType;
  if (confirmedType === undefined) {
    return { status: "failed" };
  }
  if (!unconfirmedTypes.has(confirmedType)) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  typeState.lastSent = confirmedType;
  typeState.isLastSentStored = true;
  refreshLists();
  if (storedHash === sent.documentHash && confirmedType === sent.pageType) {
    clearPending();
    return { status: "saved", revision: stored.revision };
  }
  attempt.expectedRevision = stored.revision;
  unconfirmed.clear();
  return retry();
}

async function _loadDraft(
  resources: Readonly<DraftStoreResources>,
): ReturnType<DataPageStore["load"]> {
  const { client, dataPageId, account, accountId, getPageType, typeState } =
    resources;
  const { getAccountFailure } = account;
  if (await getAccountFailure()) {
    throw new Error("The page's account is no longer signed in");
  }
  let draft: DataPageDraft | undefined;
  let cachedPageType: DataPageType | undefined;
  try {
    draft = await client.getDraft({
      dataPageId,
      expectedAccountId: accountId,
      includePageType: true,
    });
  } catch (error) {
    if (await getAccountFailure()) {
      throw new Error("The page's account is no longer signed in");
    }
    if (!(error instanceof TypeError)) {
      throw error;
    }
    // Workbox can still have a cached draft under the earlier projection.
    [draft, cachedPageType] = await Promise.all([
      client.getDraft({ dataPageId, expectedAccountId: accountId }),
      getPageType(),
    ]);
  }
  if (await getAccountFailure()) {
    throw new Error("The page's account is no longer signed in");
  }
  if (draft === undefined) {
    throw new Error("The page has no readable draft");
  }
  const pageType = draft.pageType ?? cachedPageType;
  if (pageType === undefined) {
    throw new Error("The page has no readable metadata");
  }
  typeState.lastSent = pageType;
  typeState.isLastSentStored = draft.pageType !== undefined;
  const parsedDraft = DataPageDocument.fromJson(draft.document, {
    isGadgetReadable,
  });
  if (parsedDraft.status === "ready") {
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
  return {
    ...parsedDraft,
    revision: draft.revision,
    pageType,
  };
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
  const sent = {
    documentHash: hashKey([DataPageDocument.toJson(document)]),
    pageType,
  };
  const handedOver = client.saveDraftWhileClosing({
    dataPageId,
    document,
    expectedRevision: attempt.expectedRevision,
    expectedAccountId: accountId,
    ...(pageType !== typeState.lastSent ? { pageType } : {}),
  });
  if (handedOver) {
    _recordUnconfirmedSave(attempt, sent, typeState);
  }
  return handedOver;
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
    typeState: { lastSent: "blank", isLastSentStored: true },
    refreshLists: () => {
      _refreshPageLists({ queryClient, workspaceId });
    },
  };
  return {
    requiresClosingSaveConfirmation: !isDesktop(),
    load: () => {
      return _loadDraft(resources);
    },
    save: _createSaveDraft(resources),
    saveWhileClosing: (document, revision, pageType) => {
      return _handoffDraft({ resources, document, revision, pageType });
    },
  };
}
