/*
 * Unit tests for auth IPC lifecycle hooks and session-generation race guards in
 * registerAuthHandlers.
 */
import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import { createAuthState, registerAuthHandlers } from "./registerAuthHandlers";
import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type { AuthState } from "./registerAuthHandlers";

type RegisteredHandler = (request: unknown) => Promise<unknown> | unknown;

type TokenBody = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string };
};

const STORED_REFRESH_ENTRIES = {
  "com.avandarlabs.desktop:supabase-refresh-token": "stored-refresh-token",
} as const;

function _makeDeferred(): { promise: Promise<void>; resolve: () => void } {
  let resolveDeferred: () => void = () => {};
  const promise = new Promise<void>((resolve) => {
    resolveDeferred = resolve;
  });
  return { promise, resolve: resolveDeferred };
}

function _makeFakeIpcServer(): {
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

function _makeInMemoryKeychain(
  initialEntries: Readonly<Record<string, string>> = {},
): { keychain: Keychain; store: Map<string, string> } {
  const store = new Map<string, string>(Object.entries(initialEntries));
  const keychain: Keychain = {
    set: async (serviceName, accountName, password) => {
      store.set(`${serviceName}:${accountName}`, password);
    },
    get: async (serviceName, accountName) => {
      return store.get(`${serviceName}:${accountName}`) ?? null;
    },
    delete: async (serviceName, accountName) => {
      store.delete(`${serviceName}:${accountName}`);
    },
  };
  return { keychain, store };
}

function _makeAuthHarness(
  options: Readonly<{
    keychainEntries?: Readonly<Record<string, string>>;
    tokenResponse?: Readonly<{ ok: boolean; body?: TokenBody }>;
    onAuthenticated?: (
      accessToken: string,
      userId: string,
      isCurrent: () => boolean,
    ) => Promise<void> | void;
    onSignedOut?: () => Promise<void> | void;
  }> = {},
): {
  authState: AuthState;
  store: Map<string, string>;
  fetchFn: ReturnType<typeof vi.fn>;
  invoke: ReturnType<typeof _makeFakeIpcServer>["invoke"];
} {
  const { server, invoke } = _makeFakeIpcServer();
  const { keychain, store } = _makeInMemoryKeychain(options.keychainEntries);
  const authState = createAuthState();
  const response = options.tokenResponse ?? { ok: false };
  const fetchFn = vi.fn(async () => {
    return {
      ok: response.ok,
      json: async () => {
        return response.body;
      },
    };
  });

  registerAuthHandlers(
    server,
    keychain,
    authState,
    {
      onAuthenticated: options.onAuthenticated,
      onSignedOut: options.onSignedOut,
    },
    {
      supabaseUrl: "https://auth.example.test",
      supabaseAnonKey: "anon-key",
      fetchFn,
    },
  );
  return { authState, store, fetchFn, invoke };
}

function _makeOkTokenResponse(
  options: Readonly<{ accessToken: string; userId: string }>,
): { ok: true; body: TokenBody } {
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

describe("registerAuthHandlers", () => {
  it("invokes onAuthenticated with accessToken, userId, and isCurrent on signIn", async () => {
    const onAuthenticated = vi.fn();
    const { invoke } = _makeAuthHarness({
      onAuthenticated,
      tokenResponse: _makeOkTokenResponse({
        accessToken: "access-sign-in",
        userId: "user-1",
      }),
    });

    const result = await invoke(AuthContracts.signIn, {
      email: "user-1@example.test",
      password: "secret",
    });

    expect(result.userId).toBe("user-1");
    expect(result.accessToken).toBe("access-sign-in");
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledWith(
      "access-sign-in",
      "user-1",
      expect.any(Function),
    );
  });

  it("returns the signIn result when onAuthenticated throws", async () => {
    const onAuthenticated = vi.fn(async () => {
      throw new Error("bootstrap error");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { authState, invoke } = _makeAuthHarness({
        onAuthenticated,
        tokenResponse: _makeOkTokenResponse({
          accessToken: "access-sign-in",
          userId: "user-1",
        }),
      });

      const result = await invoke(AuthContracts.signIn, {
        email: "user-1@example.test",
        password: "secret",
      });

      expect(result.userId).toBe("user-1");
      expect(authState.user?.id).toBe("user-1");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("invokes onAuthenticated with accessToken, userId, and isCurrent on getSession online refresh", async () => {
    const onAuthenticated = vi.fn();
    const { invoke } = _makeAuthHarness({
      keychainEntries: STORED_REFRESH_ENTRIES,
      onAuthenticated,
      tokenResponse: _makeOkTokenResponse({
        accessToken: "access-refreshed",
        userId: "user-2",
      }),
    });

    const result = await invoke(AuthContracts.getSession, {});

    expect(result.session?.mode).toBe("online");
    expect(result.session?.userId).toBe("user-2");
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledWith(
      "access-refreshed",
      "user-2",
      expect.any(Function),
    );
  });

  it("returns the online session when onAuthenticated throws during getSession refresh", async () => {
    const onAuthenticated = vi.fn(async () => {
      throw new Error("bootstrap error");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { invoke } = _makeAuthHarness({
        keychainEntries: STORED_REFRESH_ENTRIES,
        onAuthenticated,
        tokenResponse: _makeOkTokenResponse({
          accessToken: "access-refreshed",
          userId: "user-2",
        }),
      });

      const result = await invoke(AuthContracts.getSession, {});

      expect(result.session?.mode).toBe("online");
      expect(result.session?.userId).toBe("user-2");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("does not invoke onAuthenticated when getSession falls back to offline cached session", async () => {
    const onAuthenticated = vi.fn();
    const { invoke } = _makeAuthHarness({
      keychainEntries: {
        "com.avandarlabs.desktop:supabase-refresh-token":
          "stored-refresh-token",
        "com.avandarlabs.desktop:supabase-cached-session": JSON.stringify({
          accessToken: "cached-access",
          accessTokenExpiresAt: Date.now() + 60_000,
          userId: "user-3",
          email: "user-3@example.test",
        }),
      },
      onAuthenticated,
      tokenResponse: { ok: false },
    });

    const result = await invoke(AuthContracts.getSession, {});

    expect(result.session?.mode).toBe("offline-cached");
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("awaits onSignedOut before resolving signOut", async () => {
    const events: string[] = [];
    const hookStarted = _makeDeferred();
    const finishHook = _makeDeferred();
    const onSignedOut = vi.fn(async () => {
      events.push("hook-start");
      hookStarted.resolve();
      await finishHook.promise;
      events.push("hook-end");
    });
    const { authState, store, invoke } = _makeAuthHarness({
      keychainEntries: {
        "com.avandarlabs.desktop:supabase-refresh-token":
          "stored-refresh-token",
        "com.avandarlabs.desktop:supabase-cached-session": "{}",
      },
      onSignedOut,
    });
    authState.accessToken = {
      token: "active-token",
      expiresAt: Date.now() + 1000,
    };
    authState.user = { id: "user-1", email: "user-1@example.test" };

    let resolved = false;
    const signOutPromise = invoke(AuthContracts.signOut, {}).then((res) => {
      resolved = true;
      events.push("signOut-resolved");
      return res;
    });

    await hookStarted.promise;
    expect(events).toEqual(["hook-start"]);
    expect(resolved).toBe(false);

    finishHook.resolve();
    const result = await signOutPromise;

    expect(result).toEqual({ ok: true });
    expect(events).toEqual(["hook-start", "hook-end", "signOut-resolved"]);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
    expect(store.size).toBe(0);
  });

  it("invalidates isCurrent and keeps authState cleared when signOut runs during signIn onAuthenticated", async () => {
    const hookStarted = _makeDeferred();
    const finishHook = _makeDeferred();
    let isCurrentAtStart: boolean | undefined;
    let isCurrentAfterSignOut: boolean | undefined;
    let authStateDuringHook: unknown;

    const onSignedOut = vi.fn();
    const { authState, store, invoke } = _makeAuthHarness({
      onSignedOut,
      tokenResponse: _makeOkTokenResponse({
        accessToken: "access-stale",
        userId: "user-1",
      }),
      onAuthenticated: async (_accessToken, _userId, isCurrent) => {
        isCurrentAtStart = isCurrent();
        authStateDuringHook = authState.user;
        hookStarted.resolve();
        await finishHook.promise;
        isCurrentAfterSignOut = isCurrent();
      },
    });

    const signInPromise = invoke(AuthContracts.signIn, {
      email: "user-1@example.test",
      password: "secret",
    });

    await hookStarted.promise;
    expect(isCurrentAtStart).toBe(true);
    expect(authStateDuringHook).toBeNull();

    await invoke(AuthContracts.signOut, {});
    finishHook.resolve();
    await signInPromise;

    expect(isCurrentAfterSignOut).toBe(false);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
    expect(store.size).toBe(0);
  });

  it("coalesces concurrent getSession refreshes and holds online publication until onAuthenticated finishes", async () => {
    const hookStarted = _makeDeferred();
    const finishHook = _makeDeferred();
    const onAuthenticated = vi.fn(async () => {
      hookStarted.resolve();
      await finishHook.promise;
    });
    const { authState, fetchFn, invoke } = _makeAuthHarness({
      keychainEntries: STORED_REFRESH_ENTRIES,
      onAuthenticated,
      tokenResponse: _makeOkTokenResponse({
        accessToken: "access-refreshed",
        userId: "user-2",
      }),
    });

    const firstCall = invoke(AuthContracts.getSession, {});
    await hookStarted.promise;
    let secondSettled = false;
    const secondCall = invoke(AuthContracts.getSession, {}).then((res) => {
      secondSettled = true;
      return res;
    });

    await Promise.resolve();
    expect(secondSettled).toBe(false);
    expect(authState.user).toBeNull();

    finishHook.resolve();
    const [firstResult, secondResult] = await Promise.all([
      firstCall,
      secondCall,
    ]);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(firstResult.session?.mode).toBe("online");
    expect(secondResult.session?.mode).toBe("online");
    expect(authState.user?.id).toBe("user-2");
  });
});
