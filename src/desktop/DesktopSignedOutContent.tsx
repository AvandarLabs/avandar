import { DesktopSignedOutAction } from "./DesktopSignedOutAction/DesktopSignedOutAction";
import { DesktopSignInCheckNotice } from "./DesktopSignInCheckNotice";
import { isDesktopSignInOffered } from "./isDesktopSignInOffered";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { DesktopAccountState } from "./desktopSession.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  account: DesktopAccountState;
  snapshot: HostSnapshot;
  onStartLogin?: () => Promise<void>;
  onCancelLogin?: (loginId: string) => Promise<void>;
}>;

/**
 * Offers a sign-in once nothing is still checking for one.
 *
 * Rendered by `DesktopAccountSection` while nobody is signed in.
 */
export function DesktopSignedOutContent({
  account,
  snapshot,
  onStartLogin,
  onCancelLogin,
}: Props): ReactNode {
  if (snapshot.parts.session === "starting") {
    return <DesktopSignInCheckNotice />;
  }
  return isDesktopSignInOffered({ account, snapshot }) ? (
    <DesktopSignedOutAction
      account={account}
      onStartLogin={onStartLogin}
      onCancelLogin={onCancelLogin}
    />
  ) : null;
}
