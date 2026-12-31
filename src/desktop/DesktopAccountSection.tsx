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
  onStartLogin?: () => Promise<void>;
  onCancelLogin?: (loginId: string) => Promise<void>;
  onRefreshAccount?: () => Promise<void>;
}>;

/**
 * Whether the alert of the session part offers no Retry button, so no text may
 * ask for one. While a retry runs there is no error, and the text stays.
 */
function _isSessionRetryRefused({
  snapshot,
  sessionRetryState,
}: Pick<Props, "snapshot" | "sessionRetryState">): boolean {
  return (
    snapshot.partErrors?.session?.retryable === false ||
    sessionRetryState?.retryable === false ||
    sessionRetryState?.isStatusUnconfirmed === true
  );
}

/** Names the known person, or says that the sign-in is still checked. */
function _getKnownPersonContent({
  account,
  session,
  snapshot,
  onSignOut,
}: {
  account: DesktopAccountState;
  session: NonNullable<DesktopAccountState["session"]>;
  snapshot: HostSnapshot;
  onSignOut: Props["onSignOut"];
}): ReactNode {
  if (session.state === "refreshing" && !session.identity) {
    return <DesktopSignInCheckNotice />;
  }
  return (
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
}

/** Says only whether a sign-out is unfinished. */
function _getLockedStoreContent({
  account,
  snapshot,
  sessionRetryState,
}: Readonly<
  Pick<Props, "snapshot" | "sessionRetryState"> & {
    account: NonNullable<Props["account"]>;
  }
>): ReactNode {
  return account.hasSignOutError ? (
    <DesktopUnfinishedSignOutAlert
      isRetryRefused={_isSessionRetryRefused({ snapshot, sessionRetryState })}
    />
  ) : null;
}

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
  onStartLogin,
  onCancelLogin,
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
        <DesktopSignedOutContent
          account={account}
          snapshot={snapshot}
          onStartLogin={onStartLogin}
          onCancelLogin={onCancelLogin}
        />
      );
    })
    .with("rejected", () => {
      return (
        <DesktopSessionEndedNotice
          account={account}
          onStartLogin={onStartLogin}
          onCancelLogin={onCancelLogin}
        />
      );
    })
    .with("refreshing", "online", "offlineKnown", () => {
      return _getKnownPersonContent({ account, session, snapshot, onSignOut });
    })
    .with("storeLocked", () => {
      return _getLockedStoreContent({ account, snapshot, sessionRetryState });
    })
    .exhaustive();
}
