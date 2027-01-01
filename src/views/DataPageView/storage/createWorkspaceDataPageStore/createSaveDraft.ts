import { hashKey } from "@tanstack/react-query";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isDataPageEditRefusal } from "@/clients/dataPages/drafts/isDataPageEditRefusal";
import { Logger } from "@/utils/Logger";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type {
  AccountFailure,
  AcknowledgedDraftSave,
  DraftSaveAttempt,
  DraftSaveIdentity,
  DraftStoreResources,
  DraftTypeState,
  PendingSave,
} from "./WorkspaceDataPageStore.types";
import type {
  DataPageDraft,
  SaveDraftResult,
} from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

/** How long a stale retry waits for the closing request to identify itself. */
const CLOSING_REPLY_WAIT_MS = 2_000;

/**
 * Records an unanswered write for recovery by its document and type
 * selection.
 */
export function recordUnconfirmedSave(options: {
  attempt: PendingSave;
  sent: Readonly<DraftSaveAttempt>;
}): void {
  const { attempt, sent } = options;
  const { documentHash, selectedType, requestedType, baseType } = sent;
  const expectedStoredType = requestedType ?? baseType;
  const recorded = attempt.unconfirmed.get(documentHash) ?? [];
  // Keep distinct candidates in order of their most recent attempt.
  const olderCandidates = recorded.filter((candidate) => {
    return (
      candidate.selectedType !== selectedType ||
      candidate.expectedStoredType !== expectedStoredType
    );
  });
  attempt.unconfirmed.set(documentHash, [
    ...olderCandidates,
    { selectedType, expectedStoredType },
  ]);
}

function _acceptAcknowledgment(options: {
  typeState: DraftTypeState;
  acknowledged: Readonly<AcknowledgedDraftSave>;
}): void {
  const { typeState, acknowledged } = options;
  const { selectedType, requestedType, baseType, revision } = acknowledged;
  // A snapshot transition can acknowledge the draft while skipping its type.
  const pageType =
    requestedType === undefined || requestedType === baseType
      ? baseType
      : undefined;
  typeState.lastSent = selectedType;
  typeState.base = { revision, pageType };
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
    .getDraft({
      dataPageId,
      expectedAccountId: accountId,
      includePageType: true,
    })
    .catch((error: unknown) => {
      Logger.warn("The page could not be read for saving", {
        dataPageId,
        error,
      });
      return undefined;
    });
}

type MatchRecoveredSaveOptions = {
  resources: Readonly<DraftStoreResources>;
  attempt: PendingSave;
  sent: DraftSaveIdentity;
  retry: () => Promise<SaveDataPageResult>;
  stored: DataPageDraft;
  storedHash: string;
};

function _matchRecoveredSave(
  options: MatchRecoveredSaveOptions,
): SaveDataPageResult | Promise<SaveDataPageResult> {
  const { resources, attempt, sent, retry, stored, storedHash } = options;
  const {
    account: { clearPending },
    refreshLists,
    typeState,
  } = resources;
  const { unconfirmed } = attempt;
  const candidates = unconfirmed.get(storedHash);
  if (!candidates) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  const confirmedType = stored.pageType;
  if (confirmedType === undefined) {
    return { status: "failed" };
  }
  // The list can change the type without a new draft revision, and publishing
  // can skip a type write. Use the type to distinguish attempts when it can.
  const sameType = candidates.filter(({ expectedStoredType }) => {
    return expectedStoredType === confirmedType;
  });
  const matching = (sameType.length === 1 ? sameType : candidates).at(-1);
  if (!matching) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  typeState.lastSent = matching.selectedType;
  typeState.base = { revision: stored.revision, pageType: confirmedType };
  refreshLists();
  if (
    storedHash === sent.documentHash &&
    matching.selectedType === sent.selectedType
  ) {
    clearPending();
    return { status: "saved", revision: stored.revision };
  }
  attempt.expectedRevision = stored.revision;
  attempt.closingReply = undefined;
  unconfirmed.clear();
  return retry();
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
  const { accountId, account } = resources;
  const { getAccountFailure } = account;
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
  return _matchRecoveredSave({
    resources,
    attempt,
    sent,
    retry,
    stored,
    storedHash,
  });
}

function _consumeAcknowledgedSave(options: {
  resources: Readonly<DraftStoreResources>;
  attempt: PendingSave;
  sent: DraftSaveIdentity;
}): SaveDataPageResult | undefined {
  const { resources, attempt, sent } = options;
  const { account, refreshLists, typeState } = resources;
  const { clearPending } = account;
  const { acknowledged } = attempt;
  if (acknowledged) {
    // This revision belongs to the account that has just been confirmed.
    _acceptAcknowledgment({ typeState, acknowledged });
    refreshLists();
    if (
      acknowledged.documentHash === sent.documentHash &&
      acknowledged.selectedType === sent.selectedType
    ) {
      clearPending();
      return { status: "saved", revision: acknowledged.revision };
    }
    attempt.expectedRevision = acknowledged.revision;
    attempt.acknowledged = undefined;
    attempt.closingReply = undefined;
    attempt.unconfirmed.clear();
  }
  return undefined;
}

type FinishDraftWriteOptions = {
  resources: Readonly<DraftStoreResources>;
  attempt: PendingSave;
  write: DraftSaveAttempt;
  result: Awaited<ReturnType<typeof _writeDraft>>;
  afterWrite: AccountFailure | undefined;
};

function _finishDraftWrite(
  options: FinishDraftWriteOptions,
): SaveDataPageResult | undefined {
  const { resources, attempt, write, result, afterWrite } = options;
  const {
    account: { clearPending },
    refreshLists,
    typeState,
  } = resources;
  if (afterWrite?.status === "stale") {
    return afterWrite;
  }
  if (result === undefined) {
    recordUnconfirmedSave({ attempt, sent: write });
    return { status: "failed" };
  }
  if (afterWrite) {
    if (
      result.status === "saved" ||
      result.status === "saved-awaiting-account"
    ) {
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
    _acceptAcknowledgment({
      typeState,
      acknowledged: { ...write, revision: result.revision },
    });
    clearPending();
    refreshLists();
    return { status: "saved", revision: result.revision };
  }
  return undefined;
}

type PendingWriteOptions = {
  resources: Readonly<DraftStoreResources>;
  document: DataPageDocument.T;
  attempt: PendingSave;
  sent: DraftSaveIdentity;
  retry: () => Promise<SaveDataPageResult>;
};

async function _writePendingDraft(
  options: PendingWriteOptions,
): Promise<SaveDataPageResult> {
  const { resources, attempt, document, sent } = options;
  const {
    account: { getAccountFailure },
    typeState,
  } = resources;
  const { expectedRevision } = attempt;
  const requestedType =
    sent.selectedType === typeState.lastSent ? undefined : sent.selectedType;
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
    if (observed?.revision === expectedRevision) {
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
  const outcome = _finishDraftWrite({ ...options, write, result, afterWrite });
  return outcome ?? _reconcileDraftSave({ ...options, expectedRevision });
}

/** Saves and reconciles edits for one account-scoped workspace draft. */
export function createSaveDraft(
  resources: Readonly<DraftStoreResources>,
): DataPageStore["save"] {
  const { getPending, getAccountFailure } = resources.account;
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
    const confirmed = _consumeAcknowledgedSave({ resources, attempt, sent });
    if (confirmed) {
      return confirmed;
    }
    return _writePendingDraft({
      resources,
      document,
      attempt,
      sent,
      retry: () => {
        return save(document, revision, pageType);
      },
    });
  };
  return save;
}
