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
  it("invokes onAuthenticated with accessToken, userId, and isCurrent on signIn", async () => {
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

  it("invokes onAuthenticated with accessToken, userId, and isCurrent on getSession online refresh", async () => {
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

  it("invokes onOfflineSessionRestored and skips onAuthenticated on offline cached fallback", async () => {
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

  it("awaits onSignedOut before resolving signOut", async () => {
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
});
