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
  // This error should not occur. It implies we somehow registered
  // successfully but then did not return a user.
  throw new Error("User not found.");
}

/** Signs out the current user via desktop AuthProvider or Supabase Auth. */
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
  const { error } = await AvaSupabase.db().auth.signOut();
  if (error) {
    state.isManuallySignedOut = false;
    throw error;
  }
  try {
    if (typeof caches !== "undefined") {
      const names = await caches.keys();
      await Promise.allSettled(
        names
          .filter((name) => {
            return name.startsWith("supabase-");
          })
          .map((name) => {
            return caches.delete(name);
          }),
      );
    }
  } catch {
    // CacheStorage can be unavailable even after authentication signs out.
    // Draft cache keys also isolate accounts when cleanup cannot finish.
  }
}
