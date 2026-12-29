/*
 * Shared fake IPC server, controllable keychain, and auth harness fixtures for
 * registerAuthHandlers unit test suites.
 */

import { vi } from "vitest";
import { AuthContracts } from "../../../../../../shared/platform/ipc/contracts/AuthContracts";
import { createAuthState, registerAuthHandlers } from "../registerAuthHandlers";
import type {
  DesktopSession,
  Owner,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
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

/** Paired start/finish deferred handles for pausing an async step in tests. */
export type DeferredGate = {
  start: DeferredHandle;
  done: DeferredHandle;
};

/** Creates a manually resolvable promise for concurrency tests. */
export function makeDeferred(): DeferredHandle {
  let resolveDeferred: () => void = () => {};
  const promise = new Promise<void>((resolve) => {
    resolveDeferred = resolve;
  });
  return { promise, resolve: resolveDeferred };
}

/** Creates a start/done deferred pair for gating an in-flight async step. */
export function makeDeferredGate(): DeferredGate {
  return { start: makeDeferred(), done: makeDeferred() };
}

/** Builds a synthetic OK token exchange response for a test user. */
export function makeOkTokenResponse(
  options: Readonly<{
    accessToken: string;
    userId: string;
    expiresIn?: number;
  }>,
): { ok: true; body: TestTokenBody } {
  return {
    ok: true,
    body: {
      access_token: options.accessToken,
      refresh_token: `refresh-${options.userId}`,
      expires_in: options.expiresIn ?? 3600,
      user: { id: options.userId, email: `${options.userId}@example.test` },
    },
  };
}

/** Builds a synthetic JSON `fetch` reply; omitting `body` yields `!ok`. */
export function makeJsonResponse(body?: unknown): {
  ok: boolean;
  json: () => Promise<unknown>;
} {
  return {
    ok: body !== undefined,
    json: async () => {
      return body;
    },
  };
}

/** Builds pre-populated refresh and cached-session keychain entries. */
export function makeCachedKeychainEntries(
  options: Readonly<{ userId: string; expiresAt: number }>,
): Record<string, string> {
  const { userId, expiresAt } = options;
  return {
    [STORED_REFRESH_KEYCHAIN_KEY]: `refresh-${userId}`,
    [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify({
      accessToken: `cached-${userId}`,
      accessTokenExpiresAt: expiresAt,
      userId,
      email: `${userId}@example.test`,
    }),
  };
}

/** Extracts the `email` field from a JSON password-grant request body. */
export function getEmailFromAuthRequestBody(rawBody: string): string {
  const parsed: unknown = JSON.parse(rawBody);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("email" in parsed) ||
    typeof parsed.email !== "string"
  ) {
    throw new Error("auth request body is missing an email");
  }
  return parsed.email;
}

/** Asserts `snapshot` is an active session and returns its `Owner`. */
export function expectSessionOwner(snapshot: Readonly<DesktopSession>): Owner {
  if (snapshot.kind !== "session") {
    throw new Error(`Expected session snapshot, received ${snapshot.kind}`);
  }
  return snapshot.owner;
}

/** Invokes `AuthContracts.signIn` for a synthetic test user id. */
export function signInTestUser(
  options: Readonly<{ invoke: AuthTestHarness["invoke"]; userId: string }>,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  return options.invoke(AuthContracts.signIn, {
    email: `${options.userId}@example.test`,
    password: "secret",
  });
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
