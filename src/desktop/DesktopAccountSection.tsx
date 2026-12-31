import { match } from "ts-pattern";
import { DesktopSessionEndedNotice } from "./DesktopSessionEndedNotice";
import { DesktopSessionReadAlert } from "./DesktopSessionReadAlert";
import { DesktopSignedInPerson } from "./DesktopSignedInPerson";
import { DesktopSignedOutContent } from "./DesktopSignedOutContent";
import { DesktopSignInCheckNotice } from "./DesktopSignInCheckNotice";
import { DesktopUnfinishedSignOutAlert } from "./DesktopUnfinishedSignOutAlert";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./DesktopErrorClassification";
import type { DesktopAccountState } from "./desktopSession.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  account?: DesktopAccountState;
  snapshot: HostSnapshot;
  sessionRetryState?: PartRetryUiState;
  onSignOut?: () => Promise<void>;
  onRefreshAccount?: () => Promise<void>;
}>;

/**
 * Shows who is signed in on this computer, with a way to sign out, or offers to
 * sign in. While the credential store cannot be used it only says whether a
 * sign-out is unfinished, because the alert of the session part explains the
 * rest.
 *
 * Rendered by `DesktopStart`.
 */
export function DesktopAccountSection({
  account,
  snapshot,
  sessionRetryState,
  onSignOut,
  onRefreshAccount,
}: Props): ReactNode {
  const session = account?.session;
  if (account?.hasReadError) {
    return <DesktopSessionReadAlert onRefreshAccount={onRefreshAccount} />;
  }
  if (!account || !session) {
    return null;
  }
  return match(session.state)
    .with("signedOut", () => {
      return (
        <DesktopSignedOutContent account={account} snapshot={snapshot} />
      );
    })
    .with("rejected", () => {
      return <DesktopSessionEndedNotice />;
    })
    .with("refreshing", "online", "offlineKnown", () => {
      return session.state === "refreshing" && !session.identity ? (
        <DesktopSignInCheckNotice />
      ) : (
        <DesktopSignedInPerson
          session={session}
          // A failed part also stops at the known person, for another reason,
          // and one that starts again has not asked the server yet.
          isOffline={account.isOffline && snapshot.parts.session === "ready"}
          isSigningOut={account.isSigningOut}
          hasSignOutError={account.hasSignOutError}
          onSignOut={onSignOut}
        />
      );
    })
    .with("storeLocked", () => {
      return account.hasSignOutError ? (
        <DesktopUnfinishedSignOutAlert
          // While a retry runs there is no error, and the text stays.
          // The session part's own alert offers no Retry button in these
          // cases, so the text must not ask for one.
          isRetryRefused={
            snapshot.partErrors?.session?.retryable === false ||
            sessionRetryState?.retryable === false ||
            sessionRetryState?.isStatusUnconfirmed === true
          }
        />
      ) : null;
    })
    .exhaustive();
}
