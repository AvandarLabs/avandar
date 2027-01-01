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

/** How long a stale retry waits for the closing request to identify itself. */
const CLOSING_REPLY_WAIT_MS = 2_000;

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
  unconfirmed: Map<string, DraftTypeEvidence[]>;
  acknowledged?: AcknowledgedDraftSave;
  closingReply?: Promise<void>;
};

type DraftSaveIdentity = { documentHash: string; selectedType: DataPageType };

type DraftSaveAttempt = DraftSaveIdentity & {
  requestedType: DataPageType | undefined;
  baseType: DataPageType | undefined;
};

type AcknowledgedDraftSave = DraftSaveAttempt & { revision: number };

type DraftTypeEvidence = {
  selectedType: DataPageType;
  expectedStoredType: DataPageType;
};

type DraftTypeState = {
  lastSent: DataPageType;
  base?: { revision: number; pageType: DataPageType | undefined };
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
  sent: Readonly<DraftSaveAttempt>,
): void {
  const { documentHash, selectedType, requestedType, baseType } = sent;
  const expectedStoredType = requestedType ?? baseType;
  if (expectedStoredType === undefined) {
    return;
  }
  const recorded = attempt.unconfirmed.get(documentHash) ?? [];
  const isAlreadyRecorded = recorded.some((candidate) => {
    return candidate.selectedType === selectedType && candidate.expectedStoredType === expectedStoredType;
  });
  if (!isAlreadyRecorded) {
    attempt.unconfirmed.set(documentHash, [...recorded, { selectedType, expectedStoredType }]);
  }
}

function _acceptAcknowledgment(
  typeState: DraftTypeState,
  acknowledged: Readonly<AcknowledgedDraftSave>,
): void {
  const { selectedType, requestedType, baseType, revision } = acknowledged;
  // A snapshot transition can acknowledge the draft while skipping its type.
  const pageType = requestedType === undefined || requestedType === baseType ? baseType : undefined;
  typeState.lastSent = selectedType;
  typeState.base = { revision, pageType };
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
    requestedType: DataPageType | undefined;
  }>,
): Promise<SaveDraftResult | { status: "refused" } | undefined> {
  const { resources, document, expectedRevision, requestedType } = options;
  const { dataPageId, client, accountId } = resources;
  return client
    .saveDraft({
      dataPageId,
      document,
      expectedRevision,
      expectedAccountId: accountId,
      ...(requestedType === undefined ? {} : { pageType: requestedType }),
    })
    .catch((error: unknown) => {
      if (isDataPageEditRefusal(error)) {
        return { status: "refused" } as const;
      }
      Logger.warn("The page could not be saved", { dataPageId, error });
      return undefined;
    });
}

function _readDraftForSave(
  resources: Readonly<DraftStoreResources>,
): Promise<DataPageDraft | undefined> {
  const { client, dataPageId, accountId } = resources;
  return client
    .getDraft({ dataPageId, expectedAccountId: accountId, includePageType: true })
    .catch((error: unknown) => {
      Logger.warn("The page could not be read for saving", { dataPageId, error });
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
      selectedType: pageType,
    };
    const { acknowledged } = attempt;
    if (acknowledged) {
      // This revision belongs to the account that has just been confirmed.
      _acceptAcknowledgment(typeState, acknowledged);
      refreshLists();
      if (acknowledged.documentHash === sent.documentHash && acknowledged.selectedType === pageType) {
        clearPending();
        return { status: "saved", revision: acknowledged.revision };
      }
      attempt.expectedRevision = acknowledged.revision;
      attempt.acknowledged = undefined;
      attempt.closingReply = undefined;
      attempt.unconfirmed.clear();
    }
    const { expectedRevision } = attempt;
    const requestedType = pageType === typeState.lastSent ? undefined : pageType;
    const base = typeState.base;
    if (
      requestedType === undefined &&
      base?.revision === expectedRevision &&
      base.pageType === undefined
    ) {
      // An omitted type preserves the stored value at the revision it writes.
      // A retry can still verify that value after an offline cache miss.
      const observed = await _readDraftForSave(resources);
      const afterRead = await getAccountFailure();
      if (afterRead) {
        return afterRead;
      }
      if (observed?.revision === expectedRevision && observed.updatedBy === resources.accountId) {
        base.pageType = observed.pageType;
      }
    }
    const write: DraftSaveAttempt = {
      ...sent,
      requestedType,
      baseType: base?.revision === expectedRevision ? base.pageType : undefined,
    };
    const result = await _writeDraft({
      resources,
      document,
      expectedRevision,
      requestedType,
    });
    const afterWrite = await getAccountFailure();
    if (afterWrite?.status === "stale") {
      return afterWrite;
    }
    if (result === undefined) {
      _recordUnconfirmedSave(attempt, write);
      return { status: "failed" };
    }
    if (afterWrite) {
      if (result.status === "saved" || result.status === "saved-awaiting-account") {
        // A claim can skip the type write despite acknowledging the revision.
        attempt.acknowledged = { ...write, revision: result.revision };
      }
      return afterWrite;
    }
    if (result.status === "refused") {
      clearPending();
      return result;
    }
    if (result.status === "saved" || result.status === "saved-awaiting-account") {
      _acceptAcknowledgment(typeState, { ...write, revision: result.revision });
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

async function _waitForClosingReply(reply: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, CLOSING_REPLY_WAIT_MS);
  });
  await Promise.race([reply, timeout]);
  clearTimeout(timer);
}

async function _reconcileDraftSave(
  options: Readonly<ReconcileDraftOptions>,
): Promise<SaveDataPageResult> {
  const { resources, attempt, expectedRevision, sent, retry } = options;
  const { accountId, account, refreshLists, typeState } = resources;
  const { getAccountFailure, clearPending } = account;
  const { unconfirmed } = attempt;
  // A single snapshot keeps recovery from comparing a new draft to a cached
  // page row.
  // Stay can start the ordinary save before the keepalive reply arrives.
  // Only a stale retry needs to wait, and a lost reply must not block it.
  const [stored] = await Promise.all([
    _readDraftForSave(resources),
    attempt.closingReply && _waitForClosingReply(attempt.closingReply),
  ]);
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
  if (
    attempt.acknowledged?.revision === stored.revision &&
    attempt.acknowledged.documentHash === storedHash
  ) {
    return retry();
  }
  const candidates = unconfirmed.get(storedHash);
  if (!candidates) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  const confirmedType = stored.pageType;
  if (confirmedType === undefined) {
    return { status: "failed" };
  }
  const [matching, competing] = candidates.filter(({ expectedStoredType }) => {
    return expectedStoredType === confirmedType;
  });
  if (!matching || competing) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  typeState.lastSent = matching.selectedType;
  typeState.base = { revision: stored.revision, pageType: confirmedType };
  refreshLists();
  if (storedHash === sent.documentHash && matching.selectedType === sent.selectedType) {
    clearPending();
    return { status: "saved", revision: stored.revision };
  }
  attempt.expectedRevision = stored.revision;
  attempt.closingReply = undefined;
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
  typeState.base = { revision: draft.revision, pageType: draft.pageType };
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
    _recordUnconfirmedSave(attempt, sent);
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
    typeState: { lastSent: "blank" },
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
