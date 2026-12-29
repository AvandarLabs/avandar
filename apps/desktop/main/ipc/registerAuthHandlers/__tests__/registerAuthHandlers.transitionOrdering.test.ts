import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import {
  makeAuthHarness,
  makeDeferred,
  makeOkTokenResponse,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

describe("registerAuthHandlers transition ordering", () => {
  it("returns the new account when getSession and signIn start in the same turn", async () => {
    const onAuthenticated = vi.fn();
    const { authState, fetchFn, store, invoke } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "refresh-user-a",
      },
      fetchFn: async (url) => {
        const userId = url.includes("grant_type=password")
          ? "user-b"
          : "user-a";
        return {
          ok: true,
          json: async () => {
            return makeOkTokenResponse({
              accessToken: `access-${userId}`,
              userId,
            }).body;
          },
        };
      },
      onAuthenticated,
    });

    const sessionPromise = invoke(AuthContracts.getSession, {});
    const signInPromise = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "secret",
    });
    const [sessionResult, signInResult] = await Promise.all([
      sessionPromise,
      signInPromise,
    ]);

    expect(signInResult.userId).toBe("user-b");
    expect(sessionResult.session?.userId).toBe("user-b");
    expect(authState.user?.id).toBe("user-b");
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-b");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledExactlyOnceWith(
      "access-user-b",
      "user-b",
      expect.any(Function),
    );
  });

  it("coalesces concurrent token refreshes while the location mirror refresh is pending", async () => {
    const hookStarted = makeDeferred();
    const finishHook = makeDeferred();
    const onAuthenticated = vi.fn(async () => {
      hookStarted.resolve();
      await finishHook.promise;
    });
    const { authState, fetchFn, invoke } = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      tokenResponse: makeOkTokenResponse({
        accessToken: "fresh",
        userId: "user-a",
      }),
      onAuthenticated,
    });
    authState.user = { id: "user-a", email: "user-a@example.test" };
    authState.accessToken = { token: "expiring", expiresAt: Date.now() };

    const first = invoke(AuthContracts.refreshIfNeeded, {});
    await hookStarted.promise;
    const second = invoke(AuthContracts.refreshIfNeeded, {});
    finishHook.resolve();
    expect(await Promise.all([first, second])).toEqual([
      { refreshed: true },
      { refreshed: true },
    ]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(authState.accessToken?.token).toBe("fresh");
  });

  it("does not publish a refreshed session if signOut supersedes the mirror refresh", async () => {
    const hookStarted = makeDeferred();
    const finishHook = makeDeferred();
    let isCurrentAfterSignOut: boolean | undefined;
    const { authState, invoke, store } = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      tokenResponse: makeOkTokenResponse({
        accessToken: "stale",
        userId: "user-a",
      }),
      onAuthenticated: async (_accessToken, _userId, isCurrent) => {
        hookStarted.resolve();
        await finishHook.promise;
        isCurrentAfterSignOut = isCurrent();
      },
    });
    authState.user = { id: "user-a", email: "user-a@example.test" };
    authState.accessToken = { token: "expiring", expiresAt: Date.now() };

    const refresh = invoke(AuthContracts.refreshIfNeeded, {});
    await hookStarted.promise;
    await invoke(AuthContracts.signOut, {});
    finishHook.resolve();

    expect(await refresh).toEqual({ refreshed: false });
    expect(isCurrentAfterSignOut).toBe(false);
    expect(authState.user).toBeNull();
    expect(authState.accessToken).toBeNull();
    expect(store.size).toBe(0);
  });
});
