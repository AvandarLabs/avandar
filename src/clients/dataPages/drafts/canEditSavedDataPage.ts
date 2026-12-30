import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { UserClient } from "@/clients/UserClient";
import { DataPageAccessDenials } from "./DataPageAccessDenials/DataPageAccessDenials";
import { DataPageDraftClient } from "./DataPageDraftClient/DataPageDraftClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Session } from "@supabase/supabase-js";

/**
 * Checks the saved-page editor route against the authenticated account's live
 * permission, local creation proof, or non-denied offline draft. Route context
 * can lag authentication, so it does not supply the account for this check.
 */
export async function canEditSavedDataPage(dataPageId: DataPage.Id): Promise<boolean> {
  let observedAccountId: string | undefined;
  let hasObservedSession = false;
  let hasCapturedAccount = false;
  let accountChanged = false;
  const subscription = AuthClient.onAuthStateChange((event, session) => {
    const nextAccountId = session?.user.id;
    if (event === "SIGNED_OUT" ||
      (event === "SIGNED_IN" && !hasCapturedAccount) ||
      (hasObservedSession && observedAccountId !== nextAccountId)) {
      accountChanged = true;
    }
    hasObservedSession = true;
    observedAccountId = nextAccountId;
  });
  try {
    const session = await AuthClient.getCurrentSession();
    if (accountChanged || (hasObservedSession && observedAccountId !== session?.user.id)) {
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

    const observedDenial = DataPageAccessDenials.capture(accountPage);
    // Only the permission request's rejection can use the offline fallback.
    // Identity failures stay outside this result and always reject the route.
    const permission = await UserClient.canAccessResource({
      resourceType: "data_page", resourceId: dataPageId, minRole: "editor",
    }).then(
      (allowed) => ({ kind: "checked", allowed } as const),
      (error: unknown) => ({ kind: "unavailable", error } as const),
    );
    assertCurrentAccount(await AuthClient.getCurrentSession());
    if (permission.kind === "unavailable") {
      if (DataPageAccessDenials.has(accountPage)) {
        return false;
      }
      const hasDraft = await DataPageDraftClient.hasDraft({ dataPageId }).catch(() => false);
      assertCurrentAccount(await AuthClient.getCurrentSession());
      if (DataPageAccessDenials.has(accountPage)) {
        return false;
      }
      if (hasDraft) {
        return true;
      }
      throw permission.error;
    }
    if (permission.allowed) {
      return DataPageAccessDenials.acknowledge({ ...accountPage, observed: observedDenial });
    }
    const createdLocally = await DataPageDraftClient.isCreatedLocally({
      dataPageId, expectedAccountId: accountId,
    }).catch(() => false);
    assertCurrentAccount(await AuthClient.getCurrentSession());
    if (createdLocally) {
      return true;
    }
    DataPageAccessDenials.record(accountPage);
    return false;
  } finally {
    subscription.unsubscribe();
  }
}
