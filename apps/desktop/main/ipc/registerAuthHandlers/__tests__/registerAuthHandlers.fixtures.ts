/*
 * Shared fake IPC server, controllable keychain, and auth harness fixtures for
 * registerAuthHandlers unit test suites.
 */

import { vi } from "vitest";
import { createAuthState, registerAuthHandlers } from "../registerAuthHandlers";
import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract";
import type { Keychain } from "../../../services/createKeychain/createKeychain";
import type { IpcServer } from "../../createIpcServer/createIpcServer";
import type { AuthCommitContext } from "../AuthSessionCommitHelpers";
import type { AuthState, JobAuth } from "../registerAuthHandlers";

type RegisteredHandler = (request: unknown) => Promise<unknown> | unknown;

/** Minimal Supabase `/auth/v1/token` body shape used in auth unit tests. */
export type TestTokenBody = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string };
};

/** Keychain map pre-populated with a stored refresh token. */
export const STORED_REFRESH_KEYCHAIN_KEY =
  "com.avandarlabs.desktop:supabase-refresh-token";

/** Keychain map key for the cached offline session payload. */
export const CACHED_SESSION_KEYCHAIN_KEY =
  "com.avandarlabs.desktop:supabase-cached-session";

/** Deferred promise handle for deterministic async test orchestration. */
export type DeferredHandle = {
  promise: Promise<void>;
  resolve: () => void;
};

/** Creates a manually resolvable promise for concurrency tests. */
export function makeDeferred(): DeferredHandle {
  let resolveDeferred: () => void = () => {};
  const promise = new Promise<void>((resolve) => {
    resolveDeferred = resolve;
  });
  return { promise, resolve: resolveDeferred };
}

/** Builds a synthetic OK token exchange response for a test user. */
export function makeOkTokenResponse(
  options: Readonly<{ accessToken: string; userId: string }>,
): { ok: true; body: TestTokenBody } {
  return {
    ok: true,
    body: {
      access_token: options.accessToken,
      refresh_token: `refresh-${options.userId}`,
      expires_in: 3600,
      user: { id: options.userId, email: `${options.userId}@example.test` },
    },
  };
}

/** Builds an in-memory fake `IpcServer` and typed `invoke` caller. */
export function makeFakeIpcServer(): {
  server: IpcServer;
  invoke: <TRequest, TResponse>(
    contract: Readonly<IpcContract<TRequest, TResponse>>,
    request: TRequest,
  ) => Promise<TResponse>;
} {
  const handlers = new Map<string, RegisteredHandler>();
  const server: IpcServer = {
    handle: (contract, handler) => {
      handlers.set(contract.name, (request) => {
        return handler(contract.parseRequest(request));
      });
    },
  };
  return {
    server,
    invoke: async (contract, request) => {
      const handler = handlers.get(contract.name);
      if (!handler) {
        throw new Error(`No handler registered for ${contract.name}`);
      }
      const raw = await handler(request);
      return contract.parseResponse(raw);
    },
  };
}

/**
 * Builds an in-memory fake `Keychain` with optional interceptors for testing
 * slow writes, slow deletes, and failure paths.
 */
export function makeInMemoryKeychain(
  options: Readonly<{
    initialEntries?: Readonly<Record<string, string>>;
    onSet?: (key: string, value: string) => Promise<void> | void;
    onDelete?: (key: string) => Promise<void> | void;
    onGet?: (key: string) => Promise<void> | void;
  }> = {},
): { keychain: Keychain; store: Map<string, string> } {
  const store = new Map<string, string>(
    Object.entries(options.initialEntries ?? {}),
  );
  const keychain: Keychain = {
    set: async (serviceName, accountName, password) => {
      const key = `${serviceName}:${accountName}`;
      await options.onSet?.(key, password);
      store.set(key, password);
    },
    get: async (serviceName, accountName) => {
      const key = `${serviceName}:${accountName}`;
      await options.onGet?.(key);
      return store.get(key) ?? null;
    },
    delete: async (serviceName, accountName) => {
      const key = `${serviceName}:${accountName}`;
      await options.onDelete?.(key);
      store.delete(key);
    },
  };
  return { keychain, store };
}

/** Options for wiring a test `registerAuthHandlers` harness. */
export type AuthTestHarnessOptions = {
  keychainEntries?: Readonly<Record<string, string>>;
  keychain?: Keychain;
  store?: Map<string, string>;
  tokenResponse?: Readonly<{ ok: boolean; body?: TestTokenBody }>;
  fetchFn?: (
    input: string,
    init: Readonly<{
      method: string;
      headers: Readonly<Record<string, string>>;
      body: string;
    }>,
  ) => Promise<Readonly<{ ok: boolean; json: () => Promise<unknown> }>>;
  onPrepareAuthenticatedSession?: (
    userId: string,
    isCurrent: () => boolean,
  ) => Promise<void> | void;
  onAuthenticated?: (
    accessToken: string,
    userId: string,
    isCurrent: () => boolean,
  ) => Promise<void> | void;
  onOfflineSessionRestored?: (userId: string) => Promise<void> | void;
  onSignedOut?: () => Promise<void> | void;
};

/**
 * Builds an `AuthCommitContext` backed by an in-memory keychain and fresh
 * `AuthState` for direct `commitAuthenticatedSession` unit tests.
 */
export function makeCommitContext(
  options: Readonly<{
    initialEntries?: Readonly<Record<string, string>>;
    onSet?: (key: string, value: string) => Promise<void> | void;
  }> = {},
): {
  context: AuthCommitContext;
  authState: AuthState;
  store: Map<string, string>;
} {
  const { keychain, store } = makeInMemoryKeychain({
    initialEntries: options.initialEntries,
    onSet: options.onSet,
  });
  const authState = createAuthState();
  return {
    context: {
      supabaseUrl: "https://auth.example.test",
      supabaseAnonKey: "anon-key",
      keychain,
      fetchFn: vi.fn(),
      authState,
      sessionControl: { keychainQueue: Promise.resolve() },
    },
    authState,
    store,
  };
}

/** Returned test harness state, IPC invoker, and main-only job auth gate. */
export type AuthTestHarness = {
  authState: AuthState;
  jobAuth: JobAuth;
  store: Map<string, string>;
  fetchFn: ReturnType<typeof vi.fn>;
  invoke: ReturnType<typeof makeFakeIpcServer>["invoke"];
};

/**
 * Wires `registerAuthHandlers` against an in-memory IPC server, fake keychain,
 * and controllable `fetchFn` for unit testing without network or env state.
 */
export function makeAuthHarness(
  options: Readonly<AuthTestHarnessOptions> = {},
): AuthTestHarness {
  const { server, invoke } = makeFakeIpcServer();
  const fallbackKeychain = makeInMemoryKeychain({
    initialEntries: options.keychainEntries,
  });
  const keychain = options.keychain ?? fallbackKeychain.keychain;
  const store = options.store ?? fallbackKeychain.store;
  const authState = createAuthState();
  const response = options.tokenResponse ?? { ok: false };
  const fetchFn = vi.fn(async (input, init) => {
    if (options.fetchFn) {
      return options.fetchFn(input, init);
    }
    return {
      ok: response.ok,
      json: async () => {
        return response.body;
      },
    };
  });

  const jobAuth = registerAuthHandlers({
    server,
    keychain,
    authState,
    hooks: {
      onPrepareAuthenticatedSession: options.onPrepareAuthenticatedSession,
      onAuthenticated: options.onAuthenticated,
      onOfflineSessionRestored: options.onOfflineSessionRestored,
      onSignedOut: options.onSignedOut,
    },
    overrides: {
      supabaseUrl: "https://auth.example.test",
      supabaseAnonKey: "anon-key",
      fetchFn,
    },
  });
  return { authState, jobAuth, store, fetchFn, invoke };
}
