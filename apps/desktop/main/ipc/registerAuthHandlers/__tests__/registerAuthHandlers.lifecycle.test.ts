/*
 * Unit tests for core auth IPC lifecycle hooks in registerAuthHandlers.
 */

import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import {
  CACHED_SESSION_KEYCHAIN_KEY,
  makeAuthHarness,
  makeDeferred,
  makeOkTokenResponse,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

describe("registerAuthHandlers lifecycle hooks", () => {
  it("passes accessToken, userId, and isCurrent to onAuthenticated on signIn", async () => {
    const onAuthenticated = vi.fn();
    const { invoke } = makeAuthHarness({
      onAuthenticated,
      tokenResponse: makeOkTokenResponse({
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
      const { authState, invoke } = makeAuthHarness({
        onAuthenticated,
        tokenResponse: makeOkTokenResponse({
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

  it("passes accessToken, userId, and isCurrent to onAuthenticated on getSession online refresh", async () => {
    const onAuthenticated = vi.fn();
    const { invoke } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
      },
      onAuthenticated,
      tokenResponse: makeOkTokenResponse({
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
      const { invoke } = makeAuthHarness({
        keychainEntries: {
          [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
        },
        onAuthenticated,
        tokenResponse: makeOkTokenResponse({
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

  it("restores the offline session through onOfflineSessionRestored and skips onAuthenticated", async () => {
    const onAuthenticated = vi.fn();
    const onOfflineSessionRestored = vi.fn();
    const { invoke } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
        [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify({
          accessToken: "cached-access",
          accessTokenExpiresAt: Date.now() + 60_000,
          userId: "user-3",
          email: "user-3@example.test",
        }),
      },
      onAuthenticated,
      onOfflineSessionRestored,
      tokenResponse: { ok: false },
    });

    const result = await invoke(AuthContracts.getSession, {});

    expect(result.session?.mode).toBe("offline-cached");
    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(onOfflineSessionRestored).toHaveBeenCalledTimes(1);
    expect(onOfflineSessionRestored).toHaveBeenCalledWith("user-3");
  });

  it("fails closed without publishing authState when onOfflineSessionRestored throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { authState, invoke } = makeAuthHarness({
        keychainEntries: {
          [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
          [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify({
            accessToken: "cached-access",
            accessTokenExpiresAt: Date.now() + 60_000,
            userId: "user-3",
            email: "user-3@example.test",
          }),
        },
        onOfflineSessionRestored: () => {
          throw new Error("sqlite clear failed");
        },
        tokenResponse: { ok: false },
      });

      const result = await invoke(AuthContracts.getSession, {});

      expect(result).toEqual({ session: null });
      expect(authState.accessToken).toBeNull();
      expect(authState.user).toBeNull();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("returns null session when offline cached JSON has malformed or missing fields", async () => {
    const onOfflineSessionRestored = vi.fn();
    const { authState, invoke } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
        [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify({
          accessToken: "cached-access",
          accessTokenExpiresAt: "not-a-number",
          userId: "",
          email: "user-3@example.test",
        }),
      },
      onOfflineSessionRestored,
      tokenResponse: { ok: false },
    });

    const result = await invoke(AuthContracts.getSession, {});

    expect(result).toEqual({ session: null });
    expect(onOfflineSessionRestored).not.toHaveBeenCalled();
    expect(authState.user).toBeNull();
  });

  it("prepares the owner and refreshes the mirror before publishing a recovered offline session", async () => {
    let online = false;
    const events: string[] = [];
    const cachedSession = {
      accessToken: "cached-access",
      accessTokenExpiresAt: Date.now() - 1000,
      userId: "user-3",
      email: "user-3@example.test",
    };
    const { authState, invoke, store } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh",
        [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify(cachedSession),
      },
      fetchFn: async () => {
        return {
          ok: online,
          json: async () => {
            return makeOkTokenResponse({
              accessToken: "recovered-access",
              userId: "user-3",
            }).body;
          },
        };
      },
      onPrepareAuthenticatedSession: (userId) => {
        events.push(`prepare:${userId}`);
      },
      onAuthenticated: (accessToken, userId) => {
        events.push(
          `refresh:${userId}:${accessToken}:${authState.accessToken?.token}:${store.get(STORED_REFRESH_KEYCHAIN_KEY)}`,
        );
      },
    });

    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe(
      "offline-cached",
    );
    expect(events).toEqual([]);

    online = true;
    expect(await invoke(AuthContracts.refreshIfNeeded, {})).toEqual({
      refreshed: true,
    });
    expect(events).toEqual([
      "prepare:user-3",
      "refresh:user-3:recovered-access:cached-access:stored-refresh",
    ]);
    expect(authState.accessToken?.token).toBe("recovered-access");
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-3");
  });

  it("returns refreshed false from refreshIfNeeded when signed out, user mismatches, or superseded by signOut", async () => {
    const signedOutHarness = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-1",
        userId: "user-1",
      }),
    });
    expect(
      await signedOutHarness.invoke(AuthContracts.refreshIfNeeded, {}),
    ).toEqual({ refreshed: false });
    expect(signedOutHarness.fetchFn).not.toHaveBeenCalled();

    const mismatchHarness = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-other",
        userId: "user-other",
      }),
    });
    mismatchHarness.authState.accessToken = {
      token: "expiring",
      expiresAt: Date.now() - 1000,
    };
    mismatchHarness.authState.user = {
      id: "user-expected",
      email: "expected@example.test",
    };
    expect(
      await mismatchHarness.invoke(AuthContracts.refreshIfNeeded, {}),
    ).toEqual({ refreshed: false });
    expect(mismatchHarness.authState.user.id).toBe("user-expected");

    const fetchStarted = makeDeferred();
    const finishFetch = makeDeferred();
    const supersededHarness = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      fetchFn: async () => {
        fetchStarted.resolve();
        await finishFetch.promise;
        return {
          ok: true,
          json: async () => {
            return makeOkTokenResponse({
              accessToken: "access-stale",
              userId: "user-1",
            }).body;
          },
        };
      },
    });
    supersededHarness.authState.accessToken = {
      token: "expiring",
      expiresAt: Date.now() - 1000,
    };
    supersededHarness.authState.user = {
      id: "user-1",
      email: "user-1@example.test",
    };

    const refreshPromise = supersededHarness.invoke(
      AuthContracts.refreshIfNeeded,
      {},
    );
    await fetchStarted.promise;
    await supersededHarness.invoke(AuthContracts.signOut, {});
    finishFetch.resolve();

    expect(await refreshPromise).toEqual({ refreshed: false });
    expect(supersededHarness.authState.user).toBeNull();
    expect(supersededHarness.store.size).toBe(0);
  });

  it("keeps signOut unresolved until onSignedOut finishes", async () => {
    const events: string[] = [];
    const hookStarted = makeDeferred();
    const finishHook = makeDeferred();
    const onSignedOut = vi.fn(async () => {
      events.push("hook-start");
      hookStarted.resolve();
      await finishHook.promise;
      events.push("hook-end");
    });
    const { authState, store, invoke } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
        [CACHED_SESSION_KEYCHAIN_KEY]: "{}",
      },
      onSignedOut,
    });
    authState.accessToken = {
      token: "active-token",
      expiresAt: Date.now() + 1000,
    };
    authState.user = { id: "user-1", email: "user-1@example.test" };

    let resolved = false;
    const signOutPromise = invoke(AuthContracts.signOut, {}).then(
      (response) => {
        resolved = true;
        events.push("signOut-resolved");
        return response;
      },
    );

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
});
