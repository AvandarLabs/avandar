import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { UserClient } from "@/clients/UserClient";
import { DataPageAccessDenials } from "../DataPageAccessDenials/DataPageAccessDenials";
import { DataPageDraftClient } from "../DataPageDraftClient/DataPageDraftClient";
import { readMirroredGrants } from "../readMirroredGrants";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type {
  LivePermission,
  MirroredGrantOptions,
} from "../readMirroredGrants";
import type { Session } from "@supabase/supabase-js";

type EditorAccess = boolean | "draft-denied";

type DraftAccessOptions = {
  accountPage: Readonly<{ accountId: User.Id; dataPageId: DataPage.Id }>;
  assertCurrentAccount: (session: Session | undefined) => void;
};

type PendingResult = (session?: Session) => void;

const pendingResults = new Map<string, Set<PendingResult>>();

function _getResultKey(accountPage: DraftAccessOptions["accountPage"]): string {
  return `${accountPage.accountId}:${accountPage.dataPageId}`;
}

function _rememberLateResult(
  options: Readonly<{
    accountPage: DraftAccessOptions["accountPage"];
    accountTransition: AbortSignal;
  }>,
): Promise<void> {
  const { accountPage, accountTransition } = options;
  if (accountTransition.aborted) {
    return Promise.resolve();
  }

  const key = _getResultKey(accountPage);
  const results = pendingResults.get(key) ?? new Set<PendingResult>();
  const completed = Promise.withResolvers<void>();
  const settle = (session?: Session) => {
    if (!results.delete(settle)) {
      return;
    }
    if (results.size === 0) {
      pendingResults.delete(key);
    }
    accountTransition.removeEventListener("abort", onTransition);
    completed.resolve();
    if (session?.user.id === accountPage.accountId) {
      DataPageAccessDenials.record(accountPage);
    }
  };
  const onTransition = () => {
    settle();
  };
  results.add(settle);
  pendingResults.set(key, results);
  accountTransition.addEventListener("abort", onTransition, { once: true });

  // A subsequent opening can confirm the account if this lookup is unavailable.
  const recheckSession = async () => {
    const currentSession = await AuthClient.getCurrentSession();
    const session = currentSession ?? (await AuthClient.getCurrentSession());
    if (session !== undefined) {
      settle(session);
    }
  };
  void recheckSession().catch(() => {});
  return completed.promise;
}

async function _canUseOfflineDraft(
  options: Readonly<{
    accountPage: Readonly<{ accountId: User.Id; dataPageId: DataPage.Id }>;
    assertCurrentAccount: (session: Session | undefined) => void;
    error: unknown;
  }>,
): Promise<boolean> {
  const { accountPage, assertCurrentAccount, error } = options;
  const { dataPageId } = accountPage;
  if (DataPageAccessDenials.has(accountPage)) {
    return false;
  }
  const hasDraft = await DataPageDraftClient.hasDraft({ dataPageId }).catch(
    () => {
      return false;
    },
  );
  assertCurrentAccount(await AuthClient.getCurrentSession());
  if (DataPageAccessDenials.has(accountPage)) {
    return false;
  }
  if (hasDraft) {
    return true;
  }
  throw error;
}

async function _readLivePermission(
  options: Readonly<MirroredGrantOptions & { mirroredDraft: boolean }>,
): Promise<LivePermission> {
  const { dataPageId, mirroredDraft } = options;
  try {
    const allowed = await UserClient.canAccessResource({
      resourceType: "data_page",
      resourceId: dataPageId,
      minRole: "editor",
    });
    if (!allowed || !mirroredDraft) {
      return { kind: "checked", allowed };
    }
    return readMirroredGrants(options);
  } catch (error) {
    return { kind: "unavailable", error };
  }
}

async function _checkLocalCreation(
  options: Readonly<DraftAccessOptions>,
): Promise<boolean> {
  const { accountPage, assertCurrentAccount } = options;
  const { accountId, dataPageId } = accountPage;
  const createdLocally = await DataPageDraftClient.isCreatedLocally({
    dataPageId,
    expectedAccountId: accountId,
  }).catch(() => {
    return false;
  });
  assertCurrentAccount(await AuthClient.getCurrentSession());
  if (createdLocally) {
    return true;
  }
  DataPageAccessDenials.record(accountPage);
  return false;
}

async function _wasDraftCreatedHere(
  options: Readonly<DraftAccessOptions>,
): Promise<boolean> {
  const { accountPage, assertCurrentAccount } = options;
  const { accountId, dataPageId } = accountPage;
  const createdHere = await DataPageDraftClient.isCreatedLocally({
    dataPageId,
    expectedAccountId: accountId,
  });
  assertCurrentAccount(await AuthClient.getCurrentSession());
  return createdHere;
}

type ResolveDraftAccessOptions = {
  options: Readonly<DraftAccessOptions>;
  permission: LivePermission;
  desktop: boolean;
  isLocalDraft: boolean;
  observedDenial: ReturnType<typeof DataPageAccessDenials.capture>;
};

async function _resolveDraftAccess({
  options,
  permission,
  desktop,
  isLocalDraft,
  observedDenial,
}: Readonly<ResolveDraftAccessOptions>): Promise<EditorAccess> {
  const { accountPage, assertCurrentAccount } = options;
  if (permission.kind === "unavailable") {
    const canUseDraft = await _canUseOfflineDraft({
      accountPage,
      assertCurrentAccount,
      error: permission.error,
    });
    return !canUseDraft && isLocalDraft ? "draft-denied" : canUseDraft;
  }
  if (permission.allowed) {
    if (desktop && !isLocalDraft) {
      return true;
    }
    const allowed = DataPageAccessDenials.acknowledge({
      ...accountPage,
      observed: observedDenial,
    });
    return !allowed && isLocalDraft ? "draft-denied" : allowed;
  }
  if (isLocalDraft) {
    DataPageAccessDenials.record(accountPage);
    return "draft-denied";
  }
  return _checkLocalCreation(options);
}

async function _checkDraftAccess(
  options: Readonly<
    DraftAccessOptions & {
      accountTransition: AbortSignal;
      keepWatchingUntil: (completed: Promise<unknown>) => void;
    }
  >,
): Promise<EditorAccess> {
  const {
    accountPage,
    accountTransition,
    assertCurrentAccount,
    keepWatchingUntil,
  } = options;
  const { dataPageId } = accountPage;
  const observedDenial = DataPageAccessDenials.capture(accountPage);
  const desktop = isDesktop();
  const isLocalDraft =
    desktop && (await DataPageDraftClient.hasDraft({ dataPageId }));
  if (isLocalDraft && (await _wasDraftCreatedHere(options))) {
    return true;
  }
  // Only the permission request's rejection can use the offline fallback.
  // Identity failures stay outside this result and always reject the route.
  const permission = await _readLivePermission({
    dataPageId,
    mirroredDraft: isLocalDraft,
    keepWatchingUntil,
    rememberLateResult: () => {
      return _rememberLateResult({ accountPage, accountTransition });
    },
  });
  assertCurrentAccount(await AuthClient.getCurrentSession());
  return await _resolveDraftAccess({
    options,
    permission,
    desktop,
    isLocalDraft,
    observedDenial,
  });
}

type DraftAccountWatch = {
  observedAccountId?: string;
  hasObservedSession: boolean;
  hasCapturedAccount: boolean;
  accountTransition: AbortController;
  watchUntil?: Promise<unknown>;
  close: () => void;
};

function _watchDraftAccount(): DraftAccountWatch {
  const accountTransition = new AbortController();
  let stopWatchingLateCheck: (() => void) | undefined;
  const watch: DraftAccountWatch = {
    hasObservedSession: false,
    hasCapturedAccount: false,
    accountTransition,
    close: () => {
      if (watch.watchUntil === undefined || accountTransition.signal.aborted) {
        subscription.unsubscribe();
        return;
      }
      stopWatchingLateCheck = () => {
        if (stopWatchingLateCheck !== undefined) {
          stopWatchingLateCheck = undefined;
          subscription.unsubscribe();
        }
      };
      void watch.watchUntil.then(stopWatchingLateCheck, stopWatchingLateCheck);
    },
  };
  const subscription = AuthClient.onAuthStateChange((event, session) => {
    const nextAccountId = session?.user.id;
    if (
      event === "SIGNED_OUT" ||
      (event === "SIGNED_IN" && !watch.hasCapturedAccount) ||
      (watch.hasObservedSession && watch.observedAccountId !== nextAccountId)
    ) {
      accountTransition.abort();
      stopWatchingLateCheck?.();
    }
    watch.hasObservedSession = true;
    watch.observedAccountId = nextAccountId;
  });
  return watch;
}

function _captureDraftAccount({
  session,
  watch,
}: Readonly<{
  session: Session | undefined;
  watch: DraftAccountWatch;
}>): User.Id {
  if (
    watch.accountTransition.signal.aborted ||
    (watch.hasObservedSession && watch.observedAccountId !== session?.user.id)
  ) {
    throw new Error("The account changed during the draft request");
  }
  if (session === undefined) {
    throw new Error("A signed-in account is required for draft requests");
  }
  const accountId = session.user.id as User.Id;
  watch.hasCapturedAccount = true;
  watch.hasObservedSession = true;
  watch.observedAccountId = accountId;
  return accountId;
}

function _makeAccountAssertion({
  accountPage,
  accountTransition,
}: Readonly<{
  accountPage: DraftAccessOptions["accountPage"];
  accountTransition: AbortSignal;
}>): DraftAccessOptions["assertCurrentAccount"] {
  return (session) => {
    if (
      accountTransition.aborted ||
      session?.user.id !== accountPage.accountId
    ) {
      throw new Error("The account changed during the draft request");
    }
    pendingResults.get(_getResultKey(accountPage))?.forEach((settle) => {
      settle(session);
    });
  };
}

/**
 * Checks the saved-page editor route against the authenticated account's live
 * permission, local creation proof, or non-denied offline draft. Route context
 * can lag authentication, so it does not supply the account for this check.
 */
export async function canEditSavedDataPage(
  dataPageId: DataPage.Id,
): Promise<EditorAccess> {
  const watch = _watchDraftAccount();
  try {
    const session = await AuthClient.getCurrentSession();
    const accountId = _captureDraftAccount({ session, watch });
    const accountPage = { accountId, dataPageId };
    const assertCurrentAccount = _makeAccountAssertion({
      accountPage,
      accountTransition: watch.accountTransition.signal,
    });
    assertCurrentAccount(session);
    return await _checkDraftAccess({
      accountPage,
      accountTransition: watch.accountTransition.signal,
      assertCurrentAccount,
      keepWatchingUntil: (completed) => {
        watch.watchUntil = completed;
      },
    });
  } finally {
    watch.close();
  }
}
