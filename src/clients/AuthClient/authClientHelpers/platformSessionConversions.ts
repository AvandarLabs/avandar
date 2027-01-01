import type { Session as PlatformSession } from "$/platform/types/AuthProvider.types";
import type { Session, User } from "@supabase/supabase-js";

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
