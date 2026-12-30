import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isDesktop } from "$/platform/isDesktop";
import { ServerApiSessionRefresher } from "$/ServerApiClient";
import {
  getCurrentSession,
  platformSessionToSupabaseSession,
  registerUser,
  requestPasswordResetEmail,
  signInWithPassword,
  signOutUser,
  updateEmail,
  updatePassword,
} from "@/clients/AuthClient/authClientHelpers/authClientHelpers";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { notifyExpiredSession } from "@/utils/notifications/notifyExpiredSession";
import type {
  AuthChangeReason,
  AuthProvider,
  Session as PlatformSession,
} from "$/platform/types/AuthProvider.types";
import type { AuthClientState } from "@/clients/AuthClient/authClientHelpers/authClientHelpers";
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

function _notifyDesktopAuthListeners(
  options: Readonly<{
    listeners: ReadonlySet<AuthChangeCallback>;
    platformSession: PlatformSession | undefined;
    reason: AuthChangeReason | undefined;
  }>,
): void {
  const { listeners, platformSession, reason } = options;
  const supabaseSession =
    platformSession === undefined
      ? null
      : platformSessionToSupabaseSession(platformSession);
  const event: AuthChangeEvent =
    platformSession === undefined
      ? "SIGNED_OUT"
      : reason === "token-refreshed"
        ? "TOKEN_REFRESHED"
        : "SIGNED_IN";
  Array.from(listeners).forEach((cb) => {
    if (listeners.has(cb)) {
      cb(event, supabaseSession);
    }
  });
}

function _createDesktopAuthSubscriptionFactory(): (
  callback: AuthChangeCallback,
) => Subscription {
  const listeners = new Set<AuthChangeCallback>();
  let unsub: (() => void) | undefined;
  let subscribedProvider: AuthProvider | undefined;

  const detachProvider = (): void => {
    const previousUnsub = unsub;
    unsub = undefined;
    subscribedProvider = undefined;
    previousUnsub?.();
  };

  return (callback: AuthChangeCallback): Subscription => {
    const activeProvider = PlatformRegistry.getImpls().authProvider;
    if (unsub === undefined || subscribedProvider !== activeProvider) {
      detachProvider();
      unsub = activeProvider.onAuthChange((platformSession, reason) => {
        _notifyDesktopAuthListeners({ listeners, platformSession, reason });
      });
      subscribedProvider = activeProvider;
    }
    listeners.add(callback);
    return {
      id: `desktop-${Date.now()}`,
      callback,
      unsubscribe: () => {
        listeners.delete(callback);
        if (listeners.size === 0) {
          detachProvider();
        }
      },
    };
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

function _createAuthClient(): AuthClient {
  const state: AuthClientState = { isManuallySignedOut: false };
  const subscribeDesktopAuth = _createDesktopAuthSubscriptionFactory();

  return {
    requestPasswordResetEmail,
    updatePassword,
    updateEmail,
    getCurrentSession,
    signIn: (signInParams) => {
      return signInWithPassword(signInParams, state);
    },
    register: registerUser,
    signOut: () => {
      return signOutUser(state);
    },
    onAuthStateChange: (callback): Subscription => {
      if (isDesktop()) {
        return subscribeDesktopAuth(callback);
      }
      const {
        data: { subscription },
      } = AvaSupabase.db().auth.onAuthStateChange(callback);
      return subscription;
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
