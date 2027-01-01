import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isDesktop } from "$/platform/isDesktop";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import type { Session as PlatformSession } from "$/platform/types/AuthProvider.types";
import type { Session, User, WeakPassword } from "@supabase/supabase-js";

/** Shared mutable sign-out tracking state for AuthClient. */
export type AuthClientState = {
  isManuallySignedOut: boolean;
};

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
 * rejects the request without a valid token. Pass `desktopAuthorizePath` when
 * the person came from the desktop app, so the new password leads back to it.
 */
export async function requestPasswordResetEmail(
  params: Readonly<{
    email: string;
    captchaToken?: string;
    desktopAuthorizePath?: string;
  }>,
): Promise<void> {
  const { email, captchaToken, desktopAuthorizePath } = params;
  const redirectTo = new URL("/update-password", import.meta.env.VITE_APP_URL);
  if (desktopAuthorizePath !== undefined) {
    redirectTo.searchParams.set("redirect", desktopAuthorizePath);
  }
  const { error } = await AvaSupabase.db().auth.resetPasswordForEmail(email, {
    redirectTo: redirectTo.href,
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
  if (data.user) {
    return { user: data.user };
  }
  // This error should not occur. It implies we somehow updated
  // the password successfully but then did not return a user.
  throw new Error("User not found.");
}

/** Updates the current user's email via Supabase Auth. */
export async function updateEmail(email: string): Promise<{ user: User }> {
  const { data, error } = await AvaSupabase.db().auth.updateUser({ email });
  if (error) {
    throw error;
  }
  if (data.user) {
    return { user: data.user };
  }
  // This error should not occur. It implies we somehow updated
  // the email successfully but then did not return a user.
  throw new Error("User not found.");
}

/** Reads the current session from desktop keychain or Supabase Auth. */
export async function getCurrentSession(): Promise<Session | undefined> {
  if (isDesktop()) {
    try {
      const platformSession =
        await PlatformRegistry.getImpls().authProvider.getSession();
      if (platformSession === undefined) {
        return undefined;
      }
      return platformSessionToSupabaseSession(platformSession);
    } catch (err) {
      console.error("Failed to get the current session (desktop)", err);
      return undefined;
    }
  }
  const { data, error } = await AvaSupabase.db().auth.getSession();
  if (error) {
    console.error("Failed to get the current session", error);
    return undefined;
  }
  return data.session ?? undefined;
}

/**
 * Signs in a user via desktop AuthProvider or Supabase Auth. The desktop shell
 * ignores `captchaToken`: its sign-in does not run through the browser check.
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
  if (isDesktop()) {
    const platformSession =
      await PlatformRegistry.getImpls().authProvider.signIn({
        kind: "password",
        email,
        password,
      });
    return {
      user: platformSessionToSupabaseUser(platformSession),
      session: platformSessionToSupabaseSession(platformSession),
    };
  }
  const { data, error } = await AvaSupabase.db().auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });
  if (error) {
    throw error;
  }
  state.isManuallySignedOut = false;
  return data;
}

/**
 * Registers a new user via Supabase Auth. Pass the captcha token from the
 * browser check. Once captcha is enabled on the project, the server rejects
 * the request without a valid token. Pass `desktopAuthorizePath` when the
 * person came from the desktop app, so the confirmation email leads back to it.
 * The session is undefined when the person must confirm their address first.
 */
export async function registerUser(
  registerParams: Readonly<{
    email: string;
    password: string;
    captchaToken?: string;
    desktopAuthorizePath?: string;
  }>,
): Promise<{ user: User; session: Session | undefined }> {
  const { email, password, captchaToken, desktopAuthorizePath } =
    registerParams;
  const { error, data } = await AvaSupabase.db().auth.signUp({
    email,
    password,
    options: {
      captchaToken,
      emailRedirectTo:
        desktopAuthorizePath === undefined
          ? undefined
          : new URL(desktopAuthorizePath, import.meta.env.VITE_APP_URL).href,
    },
  });
  if (error) {
    throw error;
  }
  if (data.user) {
    return { user: data.user, session: data.session ?? undefined };
  }
  // This error should not occur. It implies we somehow registered
  // successfully but then did not return a user.
  throw new Error("User not found.");
}

/**
 * Signs out the current user. In the desktop app this goes through its auth
 * provider. On the web only this browser's session ends: the person stays
 * signed in to the desktop app and to their other browsers.
 */
export async function signOutUser(state: AuthClientState): Promise<void> {
  state.isManuallySignedOut = true;
  if (isDesktop()) {
    try {
      await PlatformRegistry.getImpls().authProvider.signOut();
    } catch (err) {
      state.isManuallySignedOut = false;
      throw err;
    }
    return;
  }
  const { error } = await AvaSupabase.db().auth.signOut({
    scope: "local",
  });
  if (error) {
    state.isManuallySignedOut = false;
    throw error;
  }
}

/**
 * Approves a sign-in to the desktop app for the account of this browser, and
 * returns the link that takes the one-time code to the app. The first request
 * ties the sign-in to this account, so call it only after the person agreed.
 * Pass the `userId` of the account they agreed to. When this browser has
 * another account or none by now, nothing is approved and the result is
 * undefined.
 */
export async function approveDesktopAuthorization(
  params: Readonly<{ authorizationId: string; userId: string }>,
): Promise<string | undefined> {
  const { authorizationId, userId } = params;
  const session = await getCurrentSession();
  if (session?.user.id !== userId) {
    return undefined;
  }
  const { oauth } = AvaSupabase.db().auth;
  const { data: details, error: detailsError } =
    await oauth.getAuthorizationDetails(authorizationId);
  if (detailsError) {
    throw detailsError;
  }
  // The server already answers with the link when this account approved the
  // app before.
  if ("redirect_url" in details) {
    return details.redirect_url;
  }
  const { data: approval, error: approvalError } =
    await oauth.approveAuthorization(authorizationId, {
      skipBrowserRedirect: true,
    });
  if (approvalError) {
    throw approvalError;
  }
  return approval.redirect_url;
}
