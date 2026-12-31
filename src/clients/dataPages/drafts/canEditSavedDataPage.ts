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
  options: Readonly<{ dataPageId: DataPage.Id; mirroredDraft: boolean }>,
): Promise<
  | { kind: "checked"; allowed: boolean }
  | { kind: "unavailable"; error: unknown }
> {
  const { dataPageId, mirroredDraft } = options;
  try {
    let allowed = await UserClient.canAccessResource({
      resourceType: "data_page",
      resourceId: dataPageId,
      minRole: "editor",
    });
    if (allowed && mirroredDraft) {
      const server = createServerApiClient();
      const args = { p_data_page_id: dataPageId };
      const [mayReadPage, hasDraftGrant] = await Promise.all([
        server.rpc<boolean>("util__auth_user_may_select_data_page", args),
        server.rpc<boolean>("data_pages__auth_user_has_draft_grant", args),
      ]);
      allowed = mayReadPage === true && hasDraftGrant === true;
    }
    return { kind: "checked", allowed };
  } catch (error) {
    return { kind: "unavailable", error };
  }
}

type DraftAccessOptions = {
  accountPage: Readonly<{ accountId: User.Id; dataPageId: DataPage.Id }>;
  assertCurrentAccount: (session: Session | undefined) => void;
};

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
  options: Readonly<DraftAccessOptions>,
): Promise<EditorAccess> {
  const { accountPage, assertCurrentAccount } = options;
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
  let accountChanged = false;
  const subscription = AuthClient.onAuthStateChange((event, session) => {
    const nextAccountId = session?.user.id;
    if (
      event === "SIGNED_OUT" ||
      (event === "SIGNED_IN" && !hasCapturedAccount) ||
      (hasObservedSession && observedAccountId !== nextAccountId)
    ) {
      accountChanged = true;
    }
    hasObservedSession = true;
    observedAccountId = nextAccountId;
  });
  try {
    const session = await AuthClient.getCurrentSession();
    if (
      accountChanged ||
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
      if (accountChanged || currentSession?.user.id !== accountId) {
        throw new Error("The account changed during the draft request");
      }
    };

    return await _checkDraftAccess({ accountPage, assertCurrentAccount });
  } finally {
    subscription.unsubscribe();
  }
}
