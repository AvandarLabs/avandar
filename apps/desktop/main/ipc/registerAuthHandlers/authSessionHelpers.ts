/*
 * Keychain persistence and Supabase Auth token-exchange helpers shared by
 * registerAuthHandlers.
 */

import type { Keychain } from "../../services/createKeychain/createKeychain";

/** macOS Keychain service identifier for desktop auth entries. */
export const KEYCHAIN_SERVICE = "com.avandarlabs.desktop";

/** Keychain account key storing the Supabase refresh token. */
export const REFRESH_TOKEN_ACCOUNT = "supabase-refresh-token";

/** Keychain account key storing the offline cached session JSON payload. */
export const CACHED_SESSION_ACCOUNT = "supabase-cached-session";

/** Cached session payload stored in the keychain for offline boot fallback. */
export type CachedSessionPayload = {
  accessToken: string;
  accessTokenExpiresAt: number;
  userId: string;
  email: string;
};

/**
 * Subset of the Supabase `/auth/v1/token` JSON response used by desktop auth.
 */
export type SupabaseTokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string };
};

/** Minimal `fetch` signature required for Supabase Auth token exchanges. */
export type AuthFetch = (
  input: string,
  init: Readonly<{
    method: string;
    headers: Readonly<Record<string, string>>;
    body: string;
  }>,
) => Promise<Readonly<{ ok: boolean; json: () => Promise<unknown> }>>;

/** Configuration needed to talk to Supabase Auth and the desktop keychain. */
export type AuthTransportContext = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  keychain: Keychain;
  fetchFn: AuthFetch;
};

/**
 * Outcome of exchanging the stored keychain refresh token with Supabase Auth.
 */
export type RefreshExchangeResult =
  | { status: "missing" }
  | { status: "failed" }
  | { status: "ok"; data: SupabaseTokenResponse };

/**
 * Exchanges credentials or a refresh token against Supabase `/auth/v1/token`.
 * Returns `null` when the server responds with a non-OK status.
 */
export async function exchangeForSession(
  options: Readonly<{
    context: Readonly<AuthTransportContext>;
    grantType: "password" | "refresh_token";
    body: Record<string, unknown>;
  }>,
): Promise<SupabaseTokenResponse | null> {
  const { context, grantType, body } = options;
  if (!context.supabaseUrl || !context.supabaseAnonKey) {
    throw new Error(
      "Supabase URL or anon key missing; set VITE_SUPABASE_API_URL and VITE_SUPABASE_ANON_KEY in the desktop env.",
    );
  }
  const res = await context.fetchFn(
    `${context.supabaseUrl}/auth/v1/token?grant_type=${grantType}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: context.supabaseAnonKey,
      },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    return null;
  }
  return (await res.json()) as SupabaseTokenResponse;
}

/**
 * Reads the stored refresh token from the keychain and exchanges it with
 * Supabase Auth, distinguishing a missing token from a failed exchange.
 */
export async function exchangeStoredRefreshToken(
  context: Readonly<AuthTransportContext>,
): Promise<RefreshExchangeResult> {
  const refreshToken = await context.keychain.get(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
  );
  if (refreshToken === null) {
    return { status: "missing" };
  }
  const data = await exchangeForSession({
    context,
    grantType: "refresh_token",
    body: { refresh_token: refreshToken },
  }).catch(() => {
    return null;
  });
  return data === null ? { status: "failed" } : { status: "ok", data };
}

/** Reads and parses the cached offline session from the desktop keychain. */
export async function readCachedSession(
  keychain: Keychain,
): Promise<CachedSessionPayload | null> {
  const raw = await keychain.get(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as CachedSessionPayload;
  } catch {
    return null;
  }
}

/**
 * Persists the rotated refresh token and cached offline session in the desktop
 * keychain while `isCurrent()` stays true. Returns `false` if superseded.
 */
export async function persistSessionTokensToKeychain(
  options: Readonly<{
    keychain: Keychain;
    data: SupabaseTokenResponse;
    expiresAt: number;
    isCurrent: () => boolean;
  }>,
): Promise<boolean> {
  const { keychain, data, expiresAt, isCurrent } = options;
  if (!isCurrent()) {
    return false;
  }
  await keychain.set(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
    data.refresh_token,
  );
  if (!isCurrent()) {
    return false;
  }
  const cached: CachedSessionPayload = {
    accessToken: data.access_token,
    accessTokenExpiresAt: expiresAt,
    userId: data.user.id,
    email: data.user.email,
  };
  await keychain.set(
    KEYCHAIN_SERVICE,
    CACHED_SESSION_ACCOUNT,
    JSON.stringify(cached),
  );
  return isCurrent();
}
