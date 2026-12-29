import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

/**
 * Target web auth state recorded by the latest winning transition or
 * independent sign-out so superseded sign-ins reconcile to the active owner.
 */
export type WinningWebTarget =
  | { sequence: number; kind: "session"; session: Session }
  | { sequence: number; kind: "signedOut" };

/**
 * Shared mutable auth transition and sign-out tracking state owned by
 * `AuthClient` and passed to `authClientHelpers`.
 */
export type AuthClientState = {
  isManuallySignedOut: boolean;
  transitionSequence?: number;
  activeTransitionCount?: number;
  activeSignInCount?: number;
  activeSignOutCount?: number;
  reconcilingCount?: number;
  webMutationQueue?: Promise<void>;
  winningWebTarget?: WinningWebTarget;
  supersededWebSignInDirty?: boolean;
  onDesktopSessionSync?: (
    event: AuthChangeEvent,
    session: Session | null,
  ) => void;
  onWebSessionSync?: (event: AuthChangeEvent, session: Session | null) => void;
};

/**
 * Result of a root startup session read distinguishing a confirmed session or
 * confirmed empty state from a rejected or unavailable auth lookup.
 */
export type AuthSessionReadResult =
  | { kind: "known"; session: Session | undefined }
  | { kind: "unavailable" };
