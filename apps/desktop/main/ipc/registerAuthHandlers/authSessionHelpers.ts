/*
 * Keychain serialization, persistence, and Supabase Auth token-exchange helpers
 * shared by registerAuthHandlers.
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

/** Mutable queue tail serializing desktop keychain reads and mutations. */
export type KeychainQueueState = {
  keychainQueue: Promise<void>;
};

/**
 * Outcome of exchanging the stored keychain refresh token with Supabase Auth.
 */
export type RefreshExchangeResult =
  | { status: "missing" }
  | { status: "failed" }
  | { status: "ok"; data: SupabaseTokenResponse };

/**
 * Runs a keychain operation strictly after every previously queued keychain
 * operation settles, without letting an earlier failure poison later tasks.
 */
export function enqueueKeychainOp<T>(
  options: Readonly<{
    queueState: KeychainQueueState;
    task: () => Promise<T>;
  }>,
): Promise<T> {
  const { queueState, task } = options;
  const run = queueState.keychainQueue.then(task);
  queueState.keychainQueue = run.then(
    () => {
      return undefined;
    },
    () => {
      return undefined;
    },
  );
  return run;
}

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
 * Reads the stored refresh token after queued keychain writes/deletes settle
 * and exchanges it with Supabase Auth.
 */
export async function exchangeStoredRefreshToken(
  options: Readonly<{
    context: Readonly<AuthTransportContext>;
    queueState: KeychainQueueState;
    isCurrent: () => boolean;
  }>,
): Promise<RefreshExchangeResult> {
  const { context, queueState, isCurrent } = options;
  const refreshToken = await enqueueKeychainOp({
    queueState,
    task: async () => {
      if (!isCurrent()) {
        return null;
      }
      return context.keychain.get(KEYCHAIN_SERVICE, REFRESH_TOKEN_ACCOUNT);
    },
  });
  if (refreshToken === null || !isCurrent()) {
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

/**
 * Reads and parses the cached offline session from the desktop keychain after
 * any queued keychain mutations finish.
 */
export async function readCachedSession(
  options: Readonly<{
    keychain: Keychain;
    queueState: KeychainQueueState;
    isCurrent: () => boolean;
  }>,
): Promise<CachedSessionPayload | null> {
  const { keychain, queueState, isCurrent } = options;
  const raw = await enqueueKeychainOp({
    queueState,
    task: async () => {
      if (!isCurrent()) {
        return null;
      }
      return keychain.get(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
    },
  });
  if (raw === null || !isCurrent()) {
    return null;
  }
  try {
    return JSON.parse(raw) as CachedSessionPayload;
  } catch {
    return null;
  }
}

/**
 * Options for serializing session token persistence through the keychain queue.
 */
export type PersistSessionTokensOptions = {
  keychain: Keychain;
  queueState: KeychainQueueState;
  data: SupabaseTokenResponse;
  expiresAt: number;
  isCurrent: () => boolean;
};

/**
 * Persists the rotated refresh token and cached offline session through the
 * serialized keychain queue while `isCurrent()` remains true.
 */
export function persistSessionTokensToKeychain(
  options: Readonly<PersistSessionTokensOptions>,
): Promise<boolean> {
  const { keychain, queueState, data, expiresAt, isCurrent } = options;
  return enqueueKeychainOp({
    queueState,
    task: async () => {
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
    },
  });
}

/**
 * Deletes both desktop auth keychain entries through the serialized keychain
 * queue while `isCurrent()` stays true, attempting both before rethrowing.
 */
export function deleteSessionTokensFromKeychain(
  options: Readonly<{
    keychain: Keychain;
    queueState: KeychainQueueState;
    isCurrent: () => boolean;
  }>,
): Promise<void> {
  const { keychain, queueState, isCurrent } = options;
  return enqueueKeychainOp({
    queueState,
    task: async () => {
      let firstError: unknown;
      if (!isCurrent()) {
        return;
      }
      try {
        await keychain.delete(KEYCHAIN_SERVICE, REFRESH_TOKEN_ACCOUNT);
      } catch (err) {
        firstError = err;
      }
      if (isCurrent()) {
        try {
          await keychain.delete(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
        } catch (err) {
          if (firstError === undefined) {
            firstError = err;
          }
        }
      }
      if (firstError !== undefined) {
        throw firstError;
      }
    },
  });
}
