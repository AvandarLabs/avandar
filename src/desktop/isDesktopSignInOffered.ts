import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { DesktopAccountState } from "./desktopSession.types";

/**
 * Whether the desktop window asks the person to sign in. It does not while it
 * is still unknown who is signed in, or in a copy that cannot sign anybody in.
 *
 * Used by `DesktopAccountSection` for the sign-in button and by `DesktopStart`
 * for the text above it, so that both always agree.
 */
export function isDesktopSignInOffered(
  options: Readonly<{ account?: DesktopAccountState; snapshot: HostSnapshot }>,
): boolean {
  const { account, snapshot } = options;
  if (account?.hasReadError) {
    return false;
  }
  const state = account?.session?.state;
  // The host knows nobody until the session part has looked.
  return (
    state === "rejected" ||
    (state === "signedOut" &&
      snapshot.parts.session !== "starting" &&
      snapshot.partErrors?.session?.code !== "session_not_configured")
  );
}
