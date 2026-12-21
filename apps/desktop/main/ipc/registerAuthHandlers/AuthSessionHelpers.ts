import type { Keychain } from "../../services/createKeychain/createKeychain";

const KEYCHAIN_SERVICE = "com.avandarlabs.desktop";
const REFRESH_TOKEN_ACCOUNT = "supabase-refresh-token";
const CACHED_SESSION_ACCOUNT = "supabase-cached-session";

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
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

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
 * Options for serializing session token persistence through the keychain queue.
 */
export type PersistSessionTokensOptions = {
  keychain: Keychain;
  queueState: KeychainQueueState;
  data: SupabaseTokenResponse;
  expiresAt: number;
  isCurrent: () => boolean;
};

function _parseCachedSessionPayload(
  raw: string,
): CachedSessionPayload | undefined {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return undefined;
    }
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.userId !== "string" ||
      record.userId.trim().length === 0 ||
      typeof record.email !== "string" ||
      typeof record.accessToken !== "string" ||
      typeof record.accessTokenExpiresAt !== "number" ||
      !Number.isFinite(record.accessTokenExpiresAt)
    ) {
      return undefined;
    }
    return {
      userId: record.userId,
      email: record.email,
      accessToken: record.accessToken,
      accessTokenExpiresAt: record.accessTokenExpiresAt,
    };
  } catch {
    return undefined;
  }
}

async function _rollbackPartialKeychainWrite(
  keychain: Keychain,
): Promise<void> {
  try {
    await keychain.delete(KEYCHAIN_SERVICE, REFRESH_TOKEN_ACCOUNT);
  } catch {
    // Best-effort cleanup so a partial write never leaves a dangling token.
  }
  try {
    await keychain.delete(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
  } catch {
    // Best-effort cleanup so a partial write never leaves a dangling cache.
  }
}

function _enqueueKeychainOp<T>(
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

async function _exchangeForSession(
  options: Readonly<{
    context: Readonly<AuthTransportContext>;
    grantType: "password" | "refresh_token";
    body: Record<string, unknown>;
  }>,
): Promise<SupabaseTokenResponse | undefined> {
  const { context, grantType, body } = options;
  if (!context.supabaseUrl || !context.supabaseAnonKey) {
    throw new Error(
      "Supabase URL or anon key missing; set VITE_SUPABASE_API_URL and VITE_SUPABASE_ANON_KEY in the desktop env.",
    );
  }
  const tokenResponse = await context.fetchFn(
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
  return !tokenResponse.ok
    ? undefined
    : ((await tokenResponse.json()) as SupabaseTokenResponse);
}

async function _exchangeStoredRefreshToken(
  options: Readonly<{
    context: Readonly<AuthTransportContext>;
    queueState: KeychainQueueState;
    isCurrent: () => boolean;
  }>,
): Promise<RefreshExchangeResult> {
  const { context, queueState, isCurrent } = options;
  const refreshToken = await _enqueueKeychainOp({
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
  const data = await _exchangeForSession({
    context,
    grantType: "refresh_token",
    body: { refresh_token: refreshToken },
  }).catch(() => {
    return undefined;
  });
  return data === undefined ? { status: "failed" } : { status: "ok", data };
}

async function _readCachedSession(
  options: Readonly<{
    keychain: Keychain;
    queueState: KeychainQueueState;
    isCurrent: () => boolean;
  }>,
): Promise<CachedSessionPayload | undefined> {
  const { keychain, queueState, isCurrent } = options;
  const raw = await _enqueueKeychainOp({
    queueState,
    task: async () => {
      if (!isCurrent()) {
        return null;
      }
      return keychain.get(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
    },
  });
  if (raw === null || !isCurrent()) {
    return undefined;
  }
  return _parseCachedSessionPayload(raw);
}

function _persistSessionTokensToKeychain(
  options: Readonly<PersistSessionTokensOptions>,
): Promise<boolean> {
  const { keychain, queueState, data, expiresAt, isCurrent } = options;
  return _enqueueKeychainOp({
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
        await _rollbackPartialKeychainWrite(keychain);
        return false;
      }
      const cached: CachedSessionPayload = {
        accessToken: data.access_token,
        accessTokenExpiresAt: expiresAt,
        userId: data.user.id,
        email: data.user.email,
      };
      try {
        await keychain.set(
          KEYCHAIN_SERVICE,
          CACHED_SESSION_ACCOUNT,
          JSON.stringify(cached),
        );
      } catch (error) {
        await _rollbackPartialKeychainWrite(keychain);
        throw error;
      }
      if (!isCurrent()) {
        await _rollbackPartialKeychainWrite(keychain);
        return false;
      }
      return true;
    },
  });
}

function _deleteSessionTokensFromKeychain(
  options: Readonly<{
    keychain: Keychain;
    queueState: KeychainQueueState;
  }>,
): Promise<void> {
  const { keychain, queueState } = options;
  return _enqueueKeychainOp({
    queueState,
    task: async () => {
      let firstError: unknown;
      try {
        await keychain.delete(KEYCHAIN_SERVICE, REFRESH_TOKEN_ACCOUNT);
      } catch (error) {
        firstError = error;
      }
      try {
        await keychain.delete(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
      } catch (error) {
        if (firstError === undefined) {
          firstError = error;
        }
      }
      if (firstError !== undefined) {
        throw firstError;
      }
    },
  });
}

/**
 * Desktop keychain and Supabase Auth helpers used by `registerAuthHandlers`
 * to serialize keychain access, exchange tokens, and persist or clear the
 * offline session.
 */
export const AuthSessionHelpers = {
  /** macOS Keychain service identifier for desktop auth entries. */
  KEYCHAIN_SERVICE,
  /** Keychain account key storing the Supabase refresh token. */
  REFRESH_TOKEN_ACCOUNT,
  /** Keychain account key storing the offline cached session JSON payload. */
  CACHED_SESSION_ACCOUNT,

  /**
   * Runs a keychain operation strictly after every previously queued keychain
   * operation settles, without letting an earlier failure poison later tasks.
   *
   * Called by `AuthSessionHelpers` methods and by `AuthSessionCommitHelpers`.
   */
  enqueueKeychainOp: _enqueueKeychainOp,

  /**
   * Exchanges credentials or a refresh token against Supabase `/auth/v1/token`.
   * Returns `undefined` when the server responds with a non-OK status.
   *
   * Called by `registerAuthHandlers` during sign-in and by
   * `AuthSessionHelpers.exchangeStoredRefreshToken`.
   */
  exchangeForSession: _exchangeForSession,

  /**
   * Reads the stored refresh token after queued keychain writes/deletes settle
   * and exchanges it with Supabase Auth.
   *
   * Called by `registerAuthHandlers` and `AuthSessionCommitHelpers`.
   */
  exchangeStoredRefreshToken: _exchangeStoredRefreshToken,

  /**
   * Reads and validates the cached offline session from the desktop keychain
   * after any queued keychain mutations finish.
   *
   * Called by `AuthSessionCommitHelpers.restoreOfflineCachedSession`.
   */
  readCachedSession: _readCachedSession,

  /**
   * Stores the rotated refresh token and cached offline session. Resolves
   * true when both writes land while the session is still current.
   *
   * Called by `AuthSessionCommitHelpers.commitAuthenticatedSession` and
   * `AuthSessionCommitHelpers.refreshSessionIfNeeded`.
   */
  persistSessionTokensToKeychain: _persistSessionTokensToKeychain,

  /**
   * Deletes both desktop auth keychain entries through the serialized FIFO
   * keychain queue, attempting both keys before rethrowing.
   *
   * Called by `registerAuthHandlers` on sign-out.
   */
  deleteSessionTokensFromKeychain: _deleteSessionTokensFromKeychain,
};
