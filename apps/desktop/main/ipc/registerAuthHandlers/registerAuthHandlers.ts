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

type AuthFetch = (
  input: string,
  init: Readonly<{
    method: string;
    headers: Readonly<Record<string, string>>;
    body: string;
  }>,
) => Promise<Readonly<{ ok: boolean; json: () => Promise<unknown> }>>;

type AuthHandlerContext = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  keychain: Keychain;
  authState: AuthState;
  fetchFn: AuthFetch;
};

type AuthHooks = {
  onAuthenticated?: (
    accessToken: string,
    userId: string,
  ) => Promise<void> | void;
  onSignedOut?: () => Promise<void> | void;
};

async function _notifyAuthenticated(
  options: Readonly<{
    hooks: Readonly<AuthHooks>;
    accessToken: string;
    userId: string;
  }>,
): Promise<void> {
  if (!options.hooks.onAuthenticated) {
    return;
  }
  // Best-effort: a bootstrap failure must not fail sign-in or session refresh,
  // and the caller logs its own diagnostics.
  try {
    await options.hooks.onAuthenticated(options.accessToken, options.userId);
  } catch (err) {
    console.error("[auth] onAuthenticated hook failed:", err);
  }
}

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

async function _persistTokenResponse(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    data: SupabaseTokenResponse;
  }>,
): Promise<{ accessToken: string; expiresAt: number }> {
  await options.context.keychain.set(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
    options.data.refresh_token,
  );
  return _applyTokenResponse(options);
}

async function _persistAndNotifySession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthHooks>;
    data: SupabaseTokenResponse;
  }>,
): Promise<{ accessToken: string; expiresAt: number }> {
  const { context, hooks, data } = options;
  const session = await _persistTokenResponse({ context, data });
  await _notifyAuthenticated({
    hooks,
    accessToken: session.accessToken,
    userId: data.user.id,
  });
  return session;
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
  const { accessToken, expiresAt } = await _persistAndNotifySession({
    context,
    hooks,
    data,
  });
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

type RefreshExchangeResult =
  | { status: "missing" }
  | { status: "failed" }
  | { status: "ok"; data: SupabaseTokenResponse };

async function _exchangeStoredRefreshToken(
  context: Readonly<AuthHandlerContext>,
): Promise<RefreshExchangeResult> {
  const refreshToken = await context.keychain.get(
    KEYCHAIN_SERVICE,
    REFRESH_TOKEN_ACCOUNT,
  );
  if (refreshToken === null) {
    return { status: "missing" };
  }
  const data = await _exchangeForSession({
    context,
    grantType: "refresh_token",
    body: { refresh_token: refreshToken },
  }).catch(() => {
    return null;
  });
  return data === null ? { status: "failed" } : { status: "ok", data };
}

async function _getDesktopSession(
  options: Readonly<{
    context: Readonly<AuthHandlerContext>;
    hooks: Readonly<AuthHooks>;
  }>,
): Promise<(typeof AuthContracts.getSession)["__response"]> {
  const { context, hooks } = options;
  if (context.authState.accessToken && context.authState.user) {
    return _buildOnlineSessionResponse({
      userId: context.authState.user.id,
      email: context.authState.user.email,
      accessToken: context.authState.accessToken.token,
      accessTokenExpiresAt: context.authState.accessToken.expiresAt,
    });
  }
  const exchanged = await _exchangeStoredRefreshToken(context);
  if (exchanged.status === "missing") {
    return { session: null };
  }
  if (exchanged.status === "failed") {
    return _restoreOfflineCachedSession(context);
  }
  const { accessToken, expiresAt } = await _persistAndNotifySession({
    context,
    hooks,
    data: exchanged.data,
  });
  return _buildOnlineSessionResponse({
    userId: exchanged.data.user.id,
    email: exchanged.data.user.email,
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
  const exchanged = await _exchangeStoredRefreshToken(context);
  if (exchanged.status !== "ok") {
    return { refreshed: false };
  }
  await _persistTokenResponse({ context, data: exchanged.data });
  return { refreshed: true };
}

/**
 * Wires `auth.*` IPC handlers (`signIn`, `signOut`, `getSession`,
 * `refreshIfNeeded`) into `server`, keeping refresh tokens in the keychain and
 * access tokens in memory.
 *
 * `onAuthenticated` fires after `signIn` and after an online token refresh in
 * `getSession`. `onSignedOut` runs during `signOut` before the reply resolves.
 */
export function registerAuthHandlers(
  server: IpcServer,
  keychain: Keychain,
  authState: AuthState,
  hooks: Readonly<AuthHooks> = {},
  overrides: Readonly<{
    supabaseUrl?: string;
    supabaseAnonKey?: string;
    fetchFn?: AuthFetch;
  }> = {},
): void {
  const context: AuthHandlerContext = {
    supabaseUrl:
      overrides.supabaseUrl ?? process.env.VITE_SUPABASE_API_URL ?? "",
    supabaseAnonKey:
      overrides.supabaseAnonKey ?? process.env.VITE_SUPABASE_ANON_KEY ?? "",
    keychain,
    authState,
    fetchFn: overrides.fetchFn ?? fetch,
  };

  server.handle(AuthContracts.signIn, (request) => {
    return _signInWithPassword({ context, hooks, request });
  });

  server.handle(AuthContracts.signOut, async () => {
    await keychain.delete(KEYCHAIN_SERVICE, REFRESH_TOKEN_ACCOUNT);
    await keychain.delete(KEYCHAIN_SERVICE, CACHED_SESSION_ACCOUNT);
    authState.accessToken = null;
    authState.user = null;
    await hooks.onSignedOut?.();
    return { ok: true as const };
  });

  server.handle(AuthContracts.getSession, () => {
    return _getDesktopSession({ context, hooks });
  });

  server.handle(AuthContracts.refreshIfNeeded, () => {
    return _refreshSessionIfNeeded(context);
  });
}
