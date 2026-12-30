import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { ServerApiSessionRefresher } from "$/ServerApiClient";
import {
  getCurrentSession,
  platformSessionToSupabaseSession,
  readSessionForAuth,
  registerUser,
  requestPasswordResetEmail,
  signInWithPassword,
  signOutUser,
  updateEmail,
  updatePassword,
} from "@/clients/AuthClient/authClientHelpers/authClientHelpers";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { notifyExpiredSession } from "@/utils/notifications/notifyExpiredSession";
import type { AuthProvider } from "$/platform/types/AuthProvider.types";
import type {
  AuthClientState,
  AuthSessionReadResult,
} from "@/clients/AuthClient/authClientHelpers/authClientHelpers";
import type {
  AuthChangeEvent,
  Session,
  Subscription,
  User,
  WeakPassword,
} from "@supabase/supabase-js";

/**
 * In the Electrobun desktop shell, the sign-in, sign-out, and session-restore
 * paths use the platform layer's keychain-backed `AuthProvider`. Methods
 * without a desktop branch continue to use Supabase JS.
 */
type AuthClient = {
  /** Sends a password reset email to the user. */
  requestPasswordResetEmail: (
    params: Readonly<{ email: string; captchaToken?: string }>,
  ) => Promise<void>;
  /** Updates the current user's password. */
  updatePassword: (password: string) => Promise<{ user: User }>;
  /** Updates the current user's email. */
  updateEmail: (email: string) => Promise<{ user: User }>;
  /** Gets the currently authenticated session, or undefined. */
  getCurrentSession: () => Promise<Session | undefined>;
  /** Reads the session for root startup, distinguishing unavailable lookups. */
  readSessionForAuth: () => Promise<AuthSessionReadResult>;
  /** Signs in a user. */
  signIn: (
    signInParams: Readonly<{
      email: string;
      password: string;
      captchaToken?: string;
    }>,
  ) => Promise<{ user: User; session: Session; weakPassword?: WeakPassword }>;
  /** Registers a new user. */
  register: (
    registerParams: Readonly<{
      email: string;
      password: string;
      captchaToken?: string;
    }>,
  ) => Promise<{ user: User }>;
  /** Signs out the current user. */
  signOut: () => Promise<void>;
  /** Subscribes to auth state changes. */
  onAuthStateChange: (
    callback: (event: AuthChangeEvent, session: Session | null) => void,
  ) => Subscription;
  /** Returns whether the user manually triggered a signout. */
  isManuallySignedOut: () => boolean;
  /** Resets the manual sign out flag. */
  resetManualSignOut: () => void;
  /** Wires the app's reaction to an unrecoverable session expiry. */
  registerSessionExpiredHandler: () => void;
};

type AuthChangeCallback = (
  event: AuthChangeEvent,
  session: Session | null,
) => void;

type DesktopSubscriptionState = {
  entries: Set<{ callback: AuthChangeCallback }>;
  unsub: (() => void) | undefined;
  attachedProvider: AuthProvider | undefined;
  nextSubId: number;
};

function _readRegisteredAuthProvider(): AuthProvider | undefined {
  try {
    return PlatformRegistry.getImpls().authProvider;
  } catch {
    return undefined;
  }
}

function _emitDesktopAuthEvent(options: {
  subState: DesktopSubscriptionState;
  event: AuthChangeEvent;
  session: Session | null;
}): void {
  const { subState, event, session } = options;
  Array.from(subState.entries).forEach((entry) => {
    entry.callback(event, session);
  });
}

function _unlinkDesktopProvider(subState: DesktopSubscriptionState): void {
  const currentUnsub = subState.unsub;
  subState.unsub = undefined;
  subState.attachedProvider = undefined;
  currentUnsub?.();
}

function _ensureDesktopProviderAttached(options: {
  subState: DesktopSubscriptionState;
  provider: AuthProvider;
}): void {
  const { subState, provider } = options;
  if (subState.unsub !== undefined && subState.attachedProvider === provider) {
    return;
  }
  _unlinkDesktopProvider(subState);
  subState.attachedProvider = provider;
  subState.unsub = provider.onAuthChange((platformSession) => {
    const supabaseSession =
      platformSession === undefined
        ? null
        : platformSessionToSupabaseSession(platformSession);
    const event: AuthChangeEvent =
      platformSession === undefined ? "SIGNED_OUT" : "SIGNED_IN";
    _emitDesktopAuthEvent({ subState, event, session: supabaseSession });
  });
}

function _createDesktopAuthSubscriptionFactory(): {
  subscribe: (callback: AuthChangeCallback) => Subscription;
  emit: (event: AuthChangeEvent, session: Session | null) => void;
} {
  const subState: DesktopSubscriptionState = {
    entries: new Set(),
    unsub: undefined,
    attachedProvider: undefined,
    nextSubId: 1,
  };

  const subscribe = (callback: AuthChangeCallback): Subscription => {
    const subId = `desktop-${subState.nextSubId}`;
    subState.nextSubId += 1;
    const provider = _readRegisteredAuthProvider();
    if (provider === undefined) {
      return { id: subId, callback, unsubscribe: () => {} };
    }
    _ensureDesktopProviderAttached({ subState, provider });
    const entry = { callback };
    subState.entries.add(entry);
    let active = true;
    return {
      id: subId,
      callback,
      unsubscribe: () => {
        if (!active) {
          return;
        }
        active = false;
        subState.entries.delete(entry);
        if (subState.entries.size === 0) {
          _unlinkDesktopProvider(subState);
        }
      },
    };
  };

  return {
    subscribe,
    emit: (event, session) => {
      _emitDesktopAuthEvent({ subState, event, session });
    },
  };
}

function _registerSessionExpiredHandler(): void {
  // On expiry we show the "session expired" toast and clear the stale
  // local session. Clearing the session (rather than routing to `/signin`
  // directly) lets the existing `SIGNED_OUT` -> `useAuth` -> `_auth`
  // `beforeLoad` machinery do the redirect, which preserves the return-to
  // URL. We deliberately clear the session at the Supabase layer rather
  // than through this client's `signOut`, so it is not recorded as a
  // manual sign-out and the redirect keeps its `redirect` search param.
  ServerApiSessionRefresher.setOnExpired(() => {
    notifyExpiredSession();
    void AvaSupabase.db().auth.signOut({ scope: "local" });
  });
}

type WebSubscriptionState = {
  entries: Set<{ callback: AuthChangeCallback }>;
  unsub: (() => void) | undefined;
  nextSubId: number;
};

function _emitWebAuthEvent(options: {
  entries: Set<{ callback: AuthChangeCallback }>;
  event: AuthChangeEvent;
  session: Session | null;
}): void {
  const { entries, event, session } = options;
  Array.from(entries).forEach((entry) => {
    entry.callback(event, session);
  });
}

function _onRawWebAuthEvent(options: {
  state: AuthClientState;
  entries: Set<{ callback: AuthChangeCallback }>;
  event: AuthChangeEvent;
  session: Session | null;
}): void {
  const { state, entries, event, session } = options;
  if (event === "SIGNED_OUT") {
    if ((state.activeSignOutCount ?? 0) > 0) {
      return;
    }
    const sequence = (state.transitionSequence ?? 0) + 1;
    state.transitionSequence = sequence;
    state.winningWebTarget = { sequence, kind: "signedOut" };
    state.supersededWebSignInDirty = false;
    _emitWebAuthEvent({ entries, event: "SIGNED_OUT", session: null });
    return;
  }
  if (
    (state.reconcilingCount ?? 0) > 0 ||
    (state.activeTransitionCount ?? 0) > 0
  ) {
    return;
  }
  if (session !== null) {
    const sequence = state.transitionSequence ?? 0;
    state.transitionSequence = sequence;
    state.winningWebTarget = { sequence, kind: "session", session };
  }
  _emitWebAuthEvent({ entries, event, session });
}

function _ensureWebSubscriptionAttached(options: {
  subState: WebSubscriptionState;
  state: AuthClientState;
}): void {
  const { subState, state } = options;
  if (subState.unsub !== undefined) {
    return;
  }
  const {
    data: { subscription },
  } = AvaSupabase.db().auth.onAuthStateChange((event, session) => {
    _onRawWebAuthEvent({ state, entries: subState.entries, event, session });
  });
  subState.unsub = () => {
    subscription.unsubscribe();
  };
}

function _createWebAuthSubscriptionFactory(state: AuthClientState): {
  subscribe: (callback: AuthChangeCallback) => Subscription;
  emit: (event: AuthChangeEvent, session: Session | null) => void;
} {
  const subState: WebSubscriptionState = {
    entries: new Set(),
    unsub: undefined,
    nextSubId: 1,
  };

  const subscribe = (callback: AuthChangeCallback): Subscription => {
    const subId = `web-${subState.nextSubId}`;
    subState.nextSubId += 1;
    _ensureWebSubscriptionAttached({ subState, state });
    const entry = { callback };
    subState.entries.add(entry);
    let active = true;
    return {
      id: subId,
      callback,
      unsubscribe: () => {
        if (!active) {
          return;
        }
        active = false;
        subState.entries.delete(entry);
        if (subState.entries.size === 0) {
          const currentUnsub = subState.unsub;
          subState.unsub = undefined;
          currentUnsub?.();
        }
      },
    };
  };

  return {
    subscribe,
    emit: (event, session) => {
      _emitWebAuthEvent({ entries: subState.entries, event, session });
    },
  };
}

function _createInitialAuthState(
  onDesktopSessionSync: AuthClientState["onDesktopSessionSync"],
): AuthClientState {
  return {
    isManuallySignedOut: false,
    transitionSequence: 0,
    activeTransitionCount: 0,
    activeSignInCount: 0,
    activeSignOutCount: 0,
    reconcilingCount: 0,
    onDesktopSessionSync,
  };
}

function _createAuthClient(): AuthClient {
  const desktopAuth = _createDesktopAuthSubscriptionFactory();
  const state = _createInitialAuthState(desktopAuth.emit);
  const webAuth = _createWebAuthSubscriptionFactory(state);
  state.onWebSessionSync = webAuth.emit;

  return {
    requestPasswordResetEmail,
    updatePassword,
    updateEmail,
    getCurrentSession: () => {
      return getCurrentSession(state);
    },
    readSessionForAuth: () => {
      return readSessionForAuth(state);
    },
    signIn: (signInParams) => {
      return signInWithPassword(signInParams, state);
    },
    register: registerUser,
    signOut: () => {
      return signOutUser(state);
    },
    onAuthStateChange: (callback): Subscription => {
      return isDesktopHost()
        ? desktopAuth.subscribe(callback)
        : webAuth.subscribe(callback);
    },
    isManuallySignedOut: (): boolean => {
      return state.isManuallySignedOut;
    },
    resetManualSignOut: (): void => {
      state.isManuallySignedOut = false;
    },
    registerSessionExpiredHandler: _registerSessionExpiredHandler,
  };
}

/** Singleton auth client abstracting web Supabase and desktop keychain auth. */
export const AuthClient = _createAuthClient();
