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
  /** Advances on every sign-in, sign-out, or independent `SIGNED_OUT`. */
  transitionSequence?: number;
  activeTransitionCount?: number;
  activeSignOutCount?: number;
  /** Number of web reconciliation or dirty-session cleanups in progress. */
  reconcilingCount?: number;
  /** Tail of the serialized web SDK mutation queue. */
  webMutationQueue?: Promise<void>;
  winningWebTarget?: WinningWebTarget;
  /** Settles when the browser user's latest reauthentication is decided. */
  webReauthentication?: PromiseWithResolvers<void>;
  /**
   * Whether a superseded web sign-in may have left its session in the SDK, so
   * reads must reconcile or clear it first.
   */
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
