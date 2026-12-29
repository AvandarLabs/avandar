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

function _createWebAuthSubscriptionFactory(state: AuthClientState): {
  subscribe: (callback: AuthChangeCallback) => Subscription;
  emit: (event: AuthChangeEvent, session: Session | null) => void;
} {
  const entries = new Set<{ callback: AuthChangeCallback }>();

  const subscribe = (callback: AuthChangeCallback): Subscription => {
    const entry = { callback };
    entries.add(entry);
    const {
      data: { subscription },
    } = AvaSupabase.db().auth.onAuthStateChange((event, session) => {
      if ((state.activeTransitionCount ?? 0) > 0) {
        return;
      }
      callback(event, session);
    });
    let active = true;
    return {
      ...subscription,
      callback,
      unsubscribe: () => {
        if (!active) {
          return;
        }
        active = false;
        entries.delete(entry);
        subscription.unsubscribe();
      },
    };
  };

  return {
    subscribe,
    emit: (event, session) => {
      Array.from(entries).forEach((entry) => {
        entry.callback(event, session);
      });
    },
  };
}

function _createAuthClient(): AuthClient {
  const desktopAuth = _createDesktopAuthSubscriptionFactory();
  const state: AuthClientState = {
    isManuallySignedOut: false,
    transitionSequence: 0,
    activeTransitionCount: 0,
    onDesktopSessionSync: desktopAuth.emit,
  };
  const webAuth = _createWebAuthSubscriptionFactory(state);
  state.onWebSessionSync = webAuth.emit;

  return {
    requestPasswordResetEmail,
    updatePassword,
    updateEmail,
    getCurrentSession,
    readSessionForAuth,
    signIn: (signInParams) => {
      return signInWithPassword(signInParams, state);
    },
    register: registerUser,
    signOut: () => {
      return signOutUser(state);
    },
    onAuthStateChange: (callback): Subscription => {
      if (isDesktopHost()) {
        return desktopAuth.subscribe(callback);
      }
      return webAuth.subscribe(callback);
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
