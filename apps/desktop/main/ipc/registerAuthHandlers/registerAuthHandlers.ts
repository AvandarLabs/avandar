import { AuthContracts } from "../../../../../shared/platform/ipc/contracts/AuthContracts";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";

/*
 * Keychain identifiers for the Avandar desktop shell. Stable strings so a
 * future migration can find and clear old entries without ambiguity.
 */
const KEYCHAIN_SERVICE = "com.avandarlabs.desktop";
const REFRESH_TOKEN_ACCOUNT = "supabase-refresh-token";
// Cached access-token-and-user payload, stored as JSON. Read at boot so
// the desktop shell can return a session offline even when the refresh
// exchange against Supabase fails (no network, etc.). This is what
// makes "quit, go offline, relaunch → still signed in" work for V1
// before the full sync engine ships.
const CACHED_SESSION_ACCOUNT = "supabase-cached-session";

type CachedSessionPayload = {
  accessToken: string;
  accessTokenExpiresAt: number;
  userId: string;
  email: string;
};

/**
 * Mutable Bun-main auth state shared between the auth IPC handler and
 * the server-api IPC handler. The Supabase access token never leaves
 * this process via persistence: only the refresh token is written to
 * the keychain, and only the (short-lived) access token crosses IPC.
 *
 * Construct one of these at boot via {@link createAuthState} and pass
 * the same instance into both `registerAuthHandlers` and
 * `registerServerApiHandlers`.
 */
export type AuthState = {
  accessToken: { token: string; expiresAt: number } | null;
  user: { id: string; email: string } | null;
};

/**
 * Creates a fresh {@link AuthState} object for the desktop boot. The
 * object is mutated in place by the auth IPC handlers; consumers (e.g.
 * the server-api handler) read whichever fields they need at request
 * time.
 */
export function createAuthState(): AuthState {
  return { accessToken: null, user: null };
}

type SupabaseTokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string };
};

type AuthHandlerContext = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  keychain: Keychain;
  authState: AuthState;
};

type AuthHooks = {
  onAuthenticated?: (accessToken: string) => Promise<void> | void;
};

async function _exchangeForSession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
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
  const res = await fetch(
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

async function _applyTokenResponse(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    data: SupabaseTokenResponse;
  }>,
): Promise<{ accessToken: string; expiresAt: number }> {
  const { context, data } = options;
  const expiresAt = Date.now() + data.expires_in * 1000;
  context.authState.accessToken = { token: data.access_token, expiresAt };
  context.authState.user = { id: data.user.id, email: data.user.email };
  // Persist the access token (+ user) into the keychain so the next boot can
  // rehydrate a session offline. Refresh-on-boot will still attempt the
  // network exchange first; this is the offline fallback.
  const cached: CachedSessionPayload = {
    accessToken: data.access_token,
    accessTokenExpiresAt: expiresAt,
    userId: data.user.id,
    email: data.user.email,
  };
  await context.keychain.set(
    KEYCHAIN_SERVICE,
    CACHED_SESSION_ACCOUNT,
    JSON.stringify(cached),
  );
  return { accessToken: data.access_token, expiresAt };
}

async function _readCachedSession(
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

async function _signInWithPassword(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthHooks>;
    request: Readonly<{ email: string; password: string }>;
  }>,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  const { context, hooks, request } = options;
  const data = await _exchangeForSession({
    context,
    grantType: "password",
    body: { email: request.email, password: request.password },
  });
  if (data === null) {
    throw new Error("Sign-in failed");
  }
  await context.keychain.set(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
    data.refresh_token,
  );
  const { accessToken, expiresAt } = await _applyTokenResponse({
    context,
    data,
  });
  if (hooks.onAuthenticated) {
    // Best-effort: a bootstrap failure shouldn't fail the sign-in call, and
    // the caller already logs its own diagnostics.
    try {
      await hooks.onAuthenticated(accessToken);
    } catch (err) {
      console.error("[auth] onAuthenticated hook failed:", err);
    }
  }
  return {
    userId: data.user.id,
    email: data.user.email,
    accessToken,
    accessTokenExpiresAt: expiresAt,
  };
}

async function _restoreOfflineCachedSession(
  context: Readonly<AuthHandlerContext>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  // Refresh failed (network down, Supabase unreachable, etc.). Fall back to
  // the cached access token written by the most recent successful sign-in /
  // refresh so local-only call paths keep working offline.
  const cached = await _readCachedSession(context.keychain);
  if (cached === null) {
    return { session: null };
  }
  context.authState.accessToken = {
    token: cached.accessToken,
    expiresAt: cached.accessTokenExpiresAt,
  };
  context.authState.user = { id: cached.userId, email: cached.email };
  return {
    session: {
      userId: cached.userId,
      email: cached.email,
      accessToken: cached.accessToken,
      accessTokenExpiresAt: cached.accessTokenExpiresAt,
      mode: "offline-cached",
    },
  };
}

type OnlineSessionResponseFields = Omit<
  NonNullable<(typeof AuthContracts.getSession)["__response"]["session"]>,
  "mode"
>;

function _buildOnlineSessionResponse(
  options: Readonly<OnlineSessionResponseFields>,
): (typeof AuthContracts.getSession)["__response"] {
  return { session: { ...options, mode: "online" } };
}

async function _getDesktopSession(
  context: Readonly<AuthHandlerContext>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  if (context.authState.accessToken && context.authState.user) {
    return _buildOnlineSessionResponse({
      userId: context.authState.user.id,
      email: context.authState.user.email,
      accessToken: context.authState.accessToken.token,
      accessTokenExpiresAt: context.authState.accessToken.expiresAt,
    });
  }
  const refreshToken = await context.keychain.get(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
  );
  if (refreshToken === null) {
    return { session: null };
  }
  const data = await _exchangeForSession({
    context,
    grantType: "refresh_token",
    body: { refresh_token: refreshToken },
  }).catch(() => {
    return null;
  });
  if (data === null) {
    return _restoreOfflineCachedSession(context);
  }
  await context.keychain.set(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
    data.refresh_token,
  );
  const { accessToken, expiresAt } = await _applyTokenResponse({
    context,
    data,
  });
  return _buildOnlineSessionResponse({
    userId: data.user.id,
    email: data.user.email,
    accessToken,
    accessTokenExpiresAt: expiresAt,
  });
}

async function _refreshSessionIfNeeded(
  context: Readonly<AuthHandlerContext>,
): Promise<(typeof AuthContracts.refreshIfNeeded)["__response"]> {
  const oneMinute = 60_000;
  if (
    context.authState.accessToken !== null &&
    context.authState.accessToken.expiresAt > Date.now() + oneMinute
  ) {
    return { refreshed: false };
  }
  const refreshToken = await context.keychain.get(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
  );
  if (refreshToken === null) {
    return { refreshed: false };
  }
  const data = await _exchangeForSession({
    context,
    grantType: "refresh_token",
    body: { refresh_token: refreshToken },
  }).catch(() => {
    return null;
  });
  if (data === null) {
    return { refreshed: false };
  }
  await context.keychain.set(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
    data.refresh_token,
  );
  await _applyTokenResponse({ context, data });
  return { refreshed: true };
}

/**
 * Wires the `auth.*` IPC handlers (`signIn`, `signOut`, `getSession`,
 * `refreshIfNeeded`) into `server`. The handlers hold the access token
 * in memory only; the refresh token is persisted through the supplied
 * keychain. The desktop webview never sees the refresh token.
 *
 * Sign-in and refresh both hit the Supabase Auth REST endpoint directly
 * (no `@supabase/supabase-js` dependency on the Bun-main side); the
 * Supabase URL and anon key are read from `VITE_SUPABASE_API_URL` /
 * `VITE_SUPABASE_ANON_KEY` so the desktop binary picks up the same
 * config the web shell uses.
 *
 * `onAuthenticated` (optional) fires after the access token is in
 * place: i.e. after both `signIn` and the post-refresh branch of
 * `getSession`. Use it to drive the snapshot bootstrap so local SQLite
 * gets populated the first time a user signs in, without the caller
 * having to pre-seed `AVA_DEV_ACCESS_TOKEN`.
 *
 * @param server - The IPC server from `createIpcServer`.
 * @param keychain - Keychain service from `createKeychain`.
 * @param authState - Shared auth state object from `createAuthState`.
 * @param hooks - Optional lifecycle callbacks.
 */
export function registerAuthHandlers(
  server: IpcServer,
  keychain: Keychain,
  authState: AuthState,
  hooks: AuthHooks = {},
): void {
  const context: AuthHandlerContext = {
    supabaseUrl: process.env.VITE_SUPABASE_API_URL ?? "",
    supabaseAnonKey: process.env.VITE_SUPABASE_ANON_KEY ?? "",
    keychain,
    authState,
  };

  server.handle(AuthContracts.signIn, (request) => {
    return _signInWithPassword({ context, hooks, request });
  });

  server.handle(AuthContracts.signOut, async () => {
    await keychain.delete(KEYCHAIN_SERVICE, REFRESH_TOKEN_ACCOUNT);
    await keychain.delete(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
    authState.accessToken = null;
    authState.user = null;
    return { ok: true as const };
  });

  server.handle(AuthContracts.getSession, () => {
    return _getDesktopSession(context);
  });

  server.handle(AuthContracts.refreshIfNeeded, () => {
    return _refreshSessionIfNeeded(context);
  });
}
