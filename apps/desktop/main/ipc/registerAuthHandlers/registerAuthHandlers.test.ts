/*
 * Unit tests for auth IPC lifecycle hooks in registerAuthHandlers.
 */
import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract";
import type { Keychain } from "../../services/createKeychain/createKeychain";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import { createAuthState, registerAuthHandlers } from "./registerAuthHandlers";

type RegisteredHandler = (request: unknown) => Promise<unknown> | unknown;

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
): {
  keychain: Keychain;
  store: Map<string, string>;
} {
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

function _makeTokenFetch(
  response: Readonly<{
    ok: boolean;
    body?: {
      access_token: string;
      refresh_token: string;
      expires_in: number;
      user: { id: string; email: string };
    };
  }>,
): () => Promise<Readonly<{ ok: boolean; json: () => Promise<unknown> }>> {
  return vi.fn(async () => {
    return {
      ok: response.ok,
      json: async () => {
        return response.body;
      },
    };
  });
}

describe("registerAuthHandlers", () => {
  it("invokes onAuthenticated with accessToken and userId on signIn", async () => {
    const { server, invoke } = _makeFakeIpcServer();
    const { keychain } = _makeInMemoryKeychain();
    const authState = createAuthState();
    const onAuthenticated = vi.fn();

    registerAuthHandlers(
      server,
      keychain,
      authState,
      { onAuthenticated },
      {
        supabaseUrl: "https://auth.example.test",
        supabaseAnonKey: "anon-key",
        fetchFn: _makeTokenFetch({
          ok: true,
          body: {
            access_token: "access-sign-in",
            refresh_token: "refresh-sign-in",
            expires_in: 3600,
            user: { id: "user-1", email: "user1@example.test" },
          },
        }),
      },
    );

    const result = await invoke(AuthContracts.signIn, {
      email: "user1@example.test",
      password: "secret",
    });

    expect(result.userId).toBe("user-1");
    expect(result.accessToken).toBe("access-sign-in");
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledWith("access-sign-in", "user-1");
  });

  it("returns the signIn result when onAuthenticated throws", async () => {
    const { server, invoke } = _makeFakeIpcServer();
    const { keychain } = _makeInMemoryKeychain();
    const authState = createAuthState();
    const onAuthenticated = vi.fn(async () => {
      throw new Error("bootstrap error");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      registerAuthHandlers(
        server,
        keychain,
        authState,
        { onAuthenticated },
        {
          supabaseUrl: "https://auth.example.test",
          supabaseAnonKey: "anon-key",
          fetchFn: _makeTokenFetch({
            ok: true,
            body: {
              access_token: "access-sign-in",
              refresh_token: "refresh-sign-in",
              expires_in: 3600,
              user: { id: "user-1", email: "user1@example.test" },
            },
          }),
        },
      );

      const result = await invoke(AuthContracts.signIn, {
        email: "user1@example.test",
        password: "secret",
      });

      expect(result.userId).toBe("user-1");
      expect(onAuthenticated).toHaveBeenCalledWith("access-sign-in", "user-1");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("invokes onAuthenticated with accessToken and userId on getSession online refresh", async () => {
    const { server, invoke } = _makeFakeIpcServer();
    const { keychain } = _makeInMemoryKeychain({
      "com.avandarlabs.desktop:supabase-refresh-token": "stored-refresh-token",
    });
    const authState = createAuthState();
    const onAuthenticated = vi.fn();

    registerAuthHandlers(
      server,
      keychain,
      authState,
      { onAuthenticated },
      {
        supabaseUrl: "https://auth.example.test",
        supabaseAnonKey: "anon-key",
        fetchFn: _makeTokenFetch({
          ok: true,
          body: {
            access_token: "access-refreshed",
            refresh_token: "rotated-refresh",
            expires_in: 3600,
            user: { id: "user-2", email: "user2@example.test" },
          },
        }),
      },
    );

    const result = await invoke(AuthContracts.getSession, {});

    expect(result.session?.mode).toBe("online");
    expect(result.session?.userId).toBe("user-2");
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledWith("access-refreshed", "user-2");
  });

  it("returns the online session when onAuthenticated throws during getSession refresh", async () => {
    const { server, invoke } = _makeFakeIpcServer();
    const { keychain } = _makeInMemoryKeychain({
      "com.avandarlabs.desktop:supabase-refresh-token": "stored-refresh-token",
    });
    const authState = createAuthState();
    const onAuthenticated = vi.fn(async () => {
      throw new Error("bootstrap error");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      registerAuthHandlers(
        server,
        keychain,
        authState,
        { onAuthenticated },
        {
          supabaseUrl: "https://auth.example.test",
          supabaseAnonKey: "anon-key",
          fetchFn: _makeTokenFetch({
            ok: true,
            body: {
              access_token: "access-refreshed",
              refresh_token: "rotated-refresh",
              expires_in: 3600,
              user: { id: "user-2", email: "user2@example.test" },
            },
          }),
        },
      );

      const result = await invoke(AuthContracts.getSession, {});

      expect(result.session?.mode).toBe("online");
      expect(result.session?.userId).toBe("user-2");
      expect(onAuthenticated).toHaveBeenCalledWith(
        "access-refreshed",
        "user-2",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("does not invoke onAuthenticated when getSession falls back to offline cached session", async () => {
    const { server, invoke } = _makeFakeIpcServer();
    const { keychain } = _makeInMemoryKeychain({
      "com.avandarlabs.desktop:supabase-refresh-token": "stored-refresh-token",
      "com.avandarlabs.desktop:supabase-cached-session": JSON.stringify({
        accessToken: "cached-access",
        accessTokenExpiresAt: Date.now() + 60_000,
        userId: "user-3",
        email: "user3@example.test",
      }),
    });
    const authState = createAuthState();
    const onAuthenticated = vi.fn();

    registerAuthHandlers(
      server,
      keychain,
      authState,
      { onAuthenticated },
      {
        supabaseUrl: "https://auth.example.test",
        supabaseAnonKey: "anon-key",
        fetchFn: _makeTokenFetch({ ok: false }),
      },
    );

    const result = await invoke(AuthContracts.getSession, {});

    expect(result.session?.mode).toBe("offline-cached");
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("awaits onSignedOut before resolving signOut", async () => {
    const { server, invoke } = _makeFakeIpcServer();
    const { keychain, store } = _makeInMemoryKeychain({
      "com.avandarlabs.desktop:supabase-refresh-token": "stored-refresh-token",
      "com.avandarlabs.desktop:supabase-cached-session": "{}",
    });
    const authState = createAuthState();
    authState.accessToken = {
      token: "active-token",
      expiresAt: Date.now() + 1000,
    };
    authState.user = { id: "user-1", email: "user1@example.test" };

    const events: string[] = [];
    let finishSignOutHook: () => void = () => {};
    const onSignedOut = vi.fn(() => {
      events.push("hook-start");
      return new Promise<void>((resolve) => {
        finishSignOutHook = () => {
          events.push("hook-end");
          resolve();
        };
      });
    });

    registerAuthHandlers(server, keychain, authState, { onSignedOut });

    let resolved = false;
    const signOutPromise = invoke(AuthContracts.signOut, {}).then((res) => {
      resolved = true;
      events.push("signOut-resolved");
      return res;
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(events).toEqual(["hook-start"]);
    expect(resolved).toBe(false);

    finishSignOutHook();
    const result = await signOutPromise;

    expect(result).toEqual({ ok: true });
    expect(events).toEqual(["hook-start", "hook-end", "signOut-resolved"]);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
    expect(store.size).toBe(0);
  });
});
