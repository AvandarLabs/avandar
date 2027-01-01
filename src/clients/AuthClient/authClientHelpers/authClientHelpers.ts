import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { AuthWebReconcileHelpers } from "./AuthWebReconcileHelpers";
import { readFencedWebSessionForAuth } from "./readFencedWebSessionForAuth";
import type { Session as PlatformSession } from "$/platform/types/AuthProvider.types";
import type {
  AuthClientState,
  AuthSessionReadResult,
} from "./authClientHelpers.types";
import type {
  AuthChangeEvent,
  Session,
  User,
  WeakPassword,
} from "@supabase/supabase-js";

export type {
  AuthClientState,
  AuthSessionReadResult,
  WinningWebTarget,
} from "./authClientHelpers.types";

function _beginAuthTransition(
  state: AuthClientState,
  reauthentication?: PromiseWithResolvers<void>,
): number {
  state.webReauthentication?.resolve();
  state.webReauthentication = reauthentication;
  const nextTransitionSequence = (state.transitionSequence ?? 0) + 1;
  state.transitionSequence = nextTransitionSequence;
  state.activeTransitionCount = (state.activeTransitionCount ?? 0) + 1;
  JobSession.beginTransition();
  return nextTransitionSequence;
}

function _endAuthTransition(state: AuthClientState): void {
  state.activeTransitionCount = Math.max(
    0,
    (state.activeTransitionCount ?? 1) - 1,
  );
}

function _emitSessionSync(options: {
  state: AuthClientState;
  event: AuthChangeEvent;
  session: Session | null;
}): void {
  const { state, event, session } = options;
  if (isDesktopHost()) {
    state.onDesktopSessionSync?.(event, session);
    return;
  }
  state.onWebSessionSync?.(event, session);
}

function _publishReprobedSession(options: {
  state: AuthClientState;
  transitionSequence: number;
  session: Session | undefined;
}): void {
  const { state, transitionSequence, session } = options;
  if (session === undefined) {
    if (!isDesktopHost()) {
      state.winningWebTarget = {
        sequence: transitionSequence,
        kind: "signedOut",
      };
    }
    JobSession.observe("SIGNED_OUT", undefined);
    _emitSessionSync({ state, event: "SIGNED_OUT", session: null });
    return;
  }
  state.isManuallySignedOut = false;
  if (!isDesktopHost()) {
    state.winningWebTarget = {
      sequence: transitionSequence,
      kind: "session",
      session,
    };
  }
  JobSession.observe("SIGNED_IN", session.user.id);
  _emitSessionSync({ state, event: "SIGNED_IN", session });
}

async function _readRawSessionForAuth(): Promise<AuthSessionReadResult> {
  if (isDesktopHost()) {
    try {
      const platformSession =
        await PlatformRegistry.getImpls().authProvider.getSession();
      if (platformSession === undefined) {
        return { kind: "known", session: undefined };
      }
      return {
        kind: "known",
        session: platformSessionToSupabaseSession(platformSession),
      };
    } catch {
      return { kind: "unavailable" };
    }
  }
  return AuthWebReconcileHelpers.readLiveWebSession();
}

async function _reprobeAfterFailedTransition(options: {
  state: AuthClientState;
  transitionSequence: number;
}): Promise<void> {
  const { state, transitionSequence } = options;
  const result = await _readRawSessionForAuth();
  if (state.transitionSequence !== transitionSequence) {
    return;
  }
  if (!isDesktopHost() && state.supersededWebSignInDirty) {
    const cleared = await AuthWebReconcileHelpers.clearDirtyWebSession({
      state,
      transitionSequence,
    });
    if (state.transitionSequence !== transitionSequence) {
      return;
    }
    if (!cleared && state.supersededWebSignInDirty) {
      JobSession.markRootBootstrapPending({ fromFailedTransition: true });
      return;
    }
    await _reprobeAfterFailedTransition({ state, transitionSequence });
    return;
  }
  if (result.kind === "unavailable") {
    JobSession.markRootBootstrapPending({ fromFailedTransition: true });
    return;
  }
  _publishReprobedSession({
    state,
    transitionSequence,
    session: result.session,
  });
}

async function _recoverFailedTransition(options: {
  state: AuthClientState;
  transitionSequence: number;
}): Promise<void> {
  const { state, transitionSequence } = options;
  if (state.transitionSequence !== transitionSequence) {
    return;
  }
  if (!isDesktopHost() && state.supersededWebSignInDirty) {
    await AuthWebReconcileHelpers.clearDirtyWebSession({
      state,
      transitionSequence,
    });
  }
  if (state.transitionSequence === transitionSequence) {
    // A failed sign-in can leave the original browser session intact.
    const reauthentication = state.webReauthentication;
    void _reprobeAfterFailedTransition({ state, transitionSequence }).finally(
      () => {
        reauthentication?.resolve();
      },
    );
  }
}

async function _signInDesktop(options: {
  email: string;
  password: string;
  state: AuthClientState;
  transitionSequence: number;
}): Promise<{ user: User; session: Session }> {
  const { email, password, state, transitionSequence } = options;
  const platformSession = await PlatformRegistry.getImpls().authProvider.signIn(
    {
      kind: "password",
      email,
      password,
    },
  );
  if (state.transitionSequence !== transitionSequence) {
    throw new Error("Sign-in superseded");
  }
  state.isManuallySignedOut = false;
  const user = platformSessionToSupabaseUser(platformSession);
  const session = platformSessionToSupabaseSession(platformSession);
  JobSession.observe("SIGNED_IN", user.id);
  return { user, session };
}

/** Synthesises a Supabase-shaped `User` from the leaner platform `Session`. */
export function platformSessionToSupabaseUser(session: PlatformSession): User {
  return {
    id: session.userId,
    email: session.email,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "",
  } as User;
}

/**
 * Synthesises a Supabase-shaped `Session` from the leaner platform `Session`.
 * The refresh token stays in the OS keychain on the bun-main side.
 */
export function platformSessionToSupabaseSession(
  session: PlatformSession,
): Session {
  const user = platformSessionToSupabaseUser(session);
  return {
    access_token: session.accessToken,
    refresh_token: "",
    expires_in: Math.max(
      0,
      Math.floor((session.accessTokenExpiresAt - Date.now()) / 1000),
    ),
    expires_at: Math.floor(session.accessTokenExpiresAt / 1000),
    token_type: "bearer",
    user,
  };
}

/**
 * Sends a password reset email via Supabase Auth. Pass the captcha token from
 * the browser check. Once captcha is enabled on the project, the server
 * rejects the request without a valid token.
 */
export async function requestPasswordResetEmail(
  params: Readonly<{ email: string; captchaToken?: string }>,
): Promise<void> {
  const { email, captchaToken } = params;
  const { error } = await AvaSupabase.db().auth.resetPasswordForEmail(email, {
    redirectTo: `${import.meta.env.VITE_APP_URL}/update-password`,
    captchaToken,
  });
  if (error) {
    throw error;
  }
}

/** Updates the current user's password via Supabase Auth. */
export async function updatePassword(
  password: string,
): Promise<{ user: User }> {
  const { data, error } = await AvaSupabase.db().auth.updateUser({ password });
  if (error) {
    throw error;
  }
  if (!data.user) {
    throw new Error("User not found.");
  }
  return { user: data.user };
}

/** Updates the current user's email via Supabase Auth. */
export async function updateEmail(email: string): Promise<{ user: User }> {
  const { data, error } = await AvaSupabase.db().auth.updateUser({ email });
  if (error) {
    throw error;
  }
  if (!data.user) {
    throw new Error("User not found.");
  }
  return { user: data.user };
}

/**
 * Reads the current session for root auth startup without logging rejections.
 * Distinguishes a confirmed empty session from an unavailable SDK or IPC
 * lookup so `useAuth` can retry bootstrap without falsely signing out.
 */
export async function readSessionForAuth(
  state?: AuthClientState,
): Promise<AuthSessionReadResult> {
  if (!isDesktopHost() && state !== undefined) {
    return readFencedWebSessionForAuth(state);
  }
  return _readRawSessionForAuth();
}

/**
 * Reads the current session from desktop keychain or Supabase Auth. During
 * web reauthentication, guards wait for a fresh, fenced read of the same user.
 */
export async function getCurrentSession(
  state?: AuthClientState,
): Promise<Session | undefined> {
  const previous = state?.winningWebTarget;
  const result = await readSessionForAuth(state);
  if (result.kind === "known") {
    return result.session;
  }
  // Saving a password can invalidate the route while sign-in is in flight.
  // Never use the previous session or read around the job ownership fence.
  const reauthentication = state?.webReauthentication;
  if (
    !state ||
    previous?.kind !== "session" ||
    !reauthentication ||
    state.transitionSequence !== previous.sequence + 1
  ) {
    return undefined;
  }
  await reauthentication.promise;
  if (state.webReauthentication !== reauthentication) {
    return undefined;
  }
  const confirmed = await readSessionForAuth(state);
  return confirmed.kind === "known" &&
    confirmed.session?.user.id === previous.session.user.id
    ? confirmed.session
    : undefined;
}

/**
 * Signs in a user via desktop AuthProvider or Supabase Auth. Signals a
 * `JobSession` transition before awaiting auth and fences superseded attempts
 * so late results cannot restore or publish an older scope.
 */
export async function signInWithPassword(
  signInParams: Readonly<{
    email: string;
    password: string;
    captchaToken?: string;
  }>,
  state: AuthClientState,
): Promise<{ user: User; session: Session; weakPassword?: WeakPassword }> {
  const { email, password, captchaToken } = signInParams;
  const desktop = isDesktopHost();
  const previous = state.winningWebTarget;
  const reauthentication =
    !desktop &&
    previous?.kind === "session" &&
    previous.sequence === state.transitionSequence &&
    previous.session.user.email === email
      ? Promise.withResolvers<void>()
      : undefined;
  const transitionSequence = _beginAuthTransition(state, reauthentication);
  try {
    if (desktop) {
      return await _signInDesktop({
        email,
        password,
        state,
        transitionSequence,
      });
    }
    const data = await AuthWebReconcileHelpers.signInWebSdk({
      email,
      password,
      captchaToken,
      state,
      transitionSequence,
    });
    reauthentication?.resolve();
    return data;
  } catch (error) {
    await _recoverFailedTransition({ state, transitionSequence });
    throw error;
  } finally {
    _endAuthTransition(state);
  }
}

/**
 * Registers a new user via Supabase Auth. Pass the captcha token from the
 * browser check. Once captcha is enabled on the project, the server rejects
 * the request without a valid token.
 */
export async function registerUser(
  registerParams: Readonly<{
    email: string;
    password: string;
    captchaToken?: string;
  }>,
): Promise<{ user: User }> {
  const { email, password, captchaToken } = registerParams;
  const { error, data } = await AvaSupabase.db().auth.signUp({
    email,
    password,
    options: { captchaToken },
  });
  if (error) {
    throw error;
  }
  if (data.user) {
    return { user: data.user };
  }
  throw new Error("User not found.");
}

/**
 * Signs out the current user via desktop AuthProvider or Supabase Auth.
 * Signals a `JobSession` transition before awaiting and re-probes actual auth
 * if sign-out fails so cleared main-process credentials are never restored.
 */
export async function signOutUser(state: AuthClientState): Promise<void> {
  state.isManuallySignedOut = true;
  const transitionSequence = _beginAuthTransition(state);
  try {
    if (isDesktopHost()) {
      await PlatformRegistry.getImpls().authProvider.signOut();
    } else {
      await AuthWebReconcileHelpers.signOutWebSdk({
        state,
        transitionSequence,
      });
    }
    if (state.transitionSequence === transitionSequence) {
      JobSession.observe("SIGNED_OUT", undefined);
      if (!isDesktopHost()) {
        state.onWebSessionSync?.("SIGNED_OUT", null);
      }
    }
  } catch (error) {
    await _recoverFailedTransition({ state, transitionSequence });
    throw error;
  } finally {
    _endAuthTransition(state);
  }
}
