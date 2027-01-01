import { isDesktop } from "$/platform/isDesktop";
import { createServerApiClient } from "$/ServerApiClient/createServerApiClient";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { UserClient } from "@/clients/UserClient";
import { DataPageAccessDenials } from "./DataPageAccessDenials/DataPageAccessDenials";
import { DataPageDraftClient } from "./DataPageDraftClient/DataPageDraftClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Session } from "@supabase/supabase-js";

type EditorAccess = boolean | "draft-denied";

type LivePermission =
  | { kind: "checked"; allowed: boolean }
  | { kind: "unavailable"; error: unknown };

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
  options: Readonly<{
    dataPageId: DataPage.Id;
    mirroredDraft: boolean;
    rememberLateResult: () => Promise<void>;
    keepWatchingUntil: (completed: Promise<unknown>) => void;
  }>,
): Promise<LivePermission> {
  const { dataPageId, mirroredDraft, rememberLateResult, keepWatchingUntil } =
    options;
  try {
    const allowed = await UserClient.canAccessResource({
      resourceType: "data_page",
      resourceId: dataPageId,
      minRole: "editor",
    });
    if (!allowed || !mirroredDraft) {
      return { kind: "checked", allowed };
    }
    const server = createServerApiClient();
    const args = { p_data_page_id: dataPageId };
    const { promise, resolve } = Promise.withResolvers<LivePermission>();
    let remaining = 2;
    let failure: LivePermission | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    let timedOut = false;
    const finish = (outcome: LivePermission) => {
      finished = true;
      clearTimeout(timer);
      resolve(outcome);
    };
    const checks = [
      "util__auth_user_may_select_data_page",
      "data_pages__auth_user_has_draft_grant",
    ].map(async (name) => {
      let outcome: LivePermission;
      try {
        const answer = await server.rpc<boolean>(name, args);
        outcome = { kind: "checked", allowed: answer === true };
      } catch (error) {
        outcome = { kind: "unavailable", error };
      }
      const denied = outcome.kind === "checked" && !outcome.allowed;
      if (finished) {
        if (timedOut && denied) {
          await rememberLateResult();
        }
        return;
      }
      if (denied) {
        finish(outcome);
        return;
      }
      remaining -= 1;
      if (remaining === 0) {
        finish(failure ?? outcome);
      } else if (outcome.kind === "unavailable") {
        failure = outcome;
        timer = setTimeout(() => {
          timedOut = true;
          keepWatchingUntil(Promise.allSettled(checks));
          finish(outcome);
        }, 4_000);
      }
    });
    return promise;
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

/**
 * Checks the saved-page editor route against the authenticated account's live
 * permission, local creation proof, or non-denied offline draft. Route context
 * can lag authentication, so it does not supply the account for this check.
 */
export async function canEditSavedDataPage(
  dataPageId: DataPage.Id,
): Promise<EditorAccess> {
  let observedAccountId: string | undefined;
  let hasObservedSession = false;
  let hasCapturedAccount = false;
  const accountTransition = new AbortController();
  let watchUntil: Promise<unknown> | undefined;
  let stopWatchingLateCheck: (() => void) | undefined;
  const subscription = AuthClient.onAuthStateChange((event, session) => {
    const nextAccountId = session?.user.id;
    if (
      event === "SIGNED_OUT" ||
      (event === "SIGNED_IN" && !hasCapturedAccount) ||
      (hasObservedSession && observedAccountId !== nextAccountId)
    ) {
      accountTransition.abort();
      stopWatchingLateCheck?.();
    }
    hasObservedSession = true;
    observedAccountId = nextAccountId;
  });
  try {
    const session = await AuthClient.getCurrentSession();
    if (
      accountTransition.signal.aborted ||
      (hasObservedSession && observedAccountId !== session?.user.id)
    ) {
      throw new Error("The account changed during the draft request");
    }
    if (session === undefined) {
      throw new Error("A signed-in account is required for draft requests");
    }
    const accountId = session.user.id as User.Id;
    const accountPage = { accountId, dataPageId };
    hasCapturedAccount = true;
    hasObservedSession = true;
    observedAccountId = accountId;
    const assertCurrentAccount = (currentSession: Session | undefined) => {
      if (
        accountTransition.signal.aborted ||
        currentSession?.user.id !== accountId
      ) {
        throw new Error("The account changed during the draft request");
      }
      pendingResults.get(_getResultKey(accountPage))?.forEach((settle) => {
        settle(currentSession);
      });
    };
    assertCurrentAccount(session);

    return await _checkDraftAccess({
      accountPage,
      accountTransition: accountTransition.signal,
      assertCurrentAccount,
      keepWatchingUntil: (completed) => {
        watchUntil = completed;
      },
    });
  } finally {
    if (watchUntil === undefined || accountTransition.signal.aborted) {
      subscription.unsubscribe();
    } else {
      stopWatchingLateCheck = () => {
        if (stopWatchingLateCheck !== undefined) {
          stopWatchingLateCheck = undefined;
          subscription.unsubscribe();
        }
      };
      void watchUntil.then(stopWatchingLateCheck, stopWatchingLateCheck);
    }
  }
}
