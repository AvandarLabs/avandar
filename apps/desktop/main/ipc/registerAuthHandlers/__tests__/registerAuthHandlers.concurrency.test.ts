/*
 * Concurrency regression tests for overlapping signIn, getSession, signOut, and
 * refreshIfNeeded transitions in registerAuthHandlers.
 */

import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import {
  makeAuthHarness,
  makeDeferred,
  makeInMemoryKeychain,
  makeOkTokenResponse,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

describe("registerAuthHandlers concurrency guards", () => {
  it("waits for an in-flight signIn when getSession runs during exchangeForSession without reading stale keychain", async () => {
    const fetchStarted = makeDeferred();
    const finishFetch = makeDeferred();
    const keychainGet = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stale-account-a-refresh",
      },
      onGet: keychainGet,
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      fetchFn: async () => {
        fetchStarted.resolve();
        await finishFetch.promise;
        return {
          ok: true,
          json: async () => {
            return makeOkTokenResponse({
              accessToken: "access-b",
              userId: "user-b",
            }).body;
          },
        };
      },
    });

    const signInPromise = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "secret",
    });
    await fetchStarted.promise;

    const sessionPromise = invoke(AuthContracts.getSession, {});
    finishFetch.resolve();

    const [signInResult, sessionResult] = await Promise.all([
      signInPromise,
      sessionPromise,
    ]);

    expect(signInResult.userId).toBe("user-b");
    expect(sessionResult.session?.mode).toBe("online");
    expect(sessionResult.session?.userId).toBe("user-b");
    expect(authState.user?.id).toBe("user-b");
    expect(keychainGet).not.toHaveBeenCalled();
  });

  it("waits for an in-flight signIn when getSession runs during onAuthenticated without cancelling signIn", async () => {
    const hookStarted = makeDeferred();
    const finishHook = makeDeferred();
    const keychainGet = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stale-account-a-refresh",
      },
      onGet: keychainGet,
    });
    const { invoke } = makeAuthHarness({
      keychain,
      store,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-b",
        userId: "user-b",
      }),
      onAuthenticated: async () => {
        hookStarted.resolve();
        await finishHook.promise;
      },
    });

    const signInPromise = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "secret",
    });
    await hookStarted.promise;

    const sessionPromise = invoke(AuthContracts.getSession, {});
    finishHook.resolve();

    const [signInResult, sessionResult] = await Promise.all([
      signInPromise,
      sessionPromise,
    ]);

    expect(signInResult.userId).toBe("user-b");
    expect(sessionResult.session?.userId).toBe("user-b");
    expect(keychainGet).not.toHaveBeenCalled();
  });

  it("rejects a superseded signIn when signOut interrupts onAuthenticated and keeps authState cleared", async () => {
    const hookStarted = makeDeferred();
    const finishHook = makeDeferred();
    let isCurrentAfterSignOut: boolean | undefined;

    const onSignedOut = vi.fn();
    const { authState, store, invoke } = makeAuthHarness({
      onSignedOut,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-stale",
        userId: "user-1",
      }),
      onAuthenticated: async (_accessToken, _userId, isCurrent) => {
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
    await invoke(AuthContracts.signOut, {});
    finishHook.resolve();

    await expect(signInPromise).rejects.toThrow("Sign-in superseded");
    expect(isCurrentAfterSignOut).toBe(false);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
    expect(store.size).toBe(0);
  });

  it("rejects superseded signIn A and clears stale authState while signIn B bootstraps", async () => {
    const hookAStarted = makeDeferred();
    const finishHookA = makeDeferred();
    const hookBStarted = makeDeferred();
    const finishHookB = makeDeferred();
    let authStateDuringHookB: unknown = "unset";

    const { authState, store, invoke } = makeAuthHarness({
      fetchFn: async (_url, init) => {
        const parsed: unknown = JSON.parse(init.body);
        if (
          typeof parsed !== "object" ||
          parsed === null ||
          !("email" in parsed) ||
          typeof parsed.email !== "string"
        ) {
          throw new Error("auth request body is missing an email");
        }
        const userId = parsed.email.startsWith("user-a") ? "user-a" : "user-b";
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
      onAuthenticated: async (_accessToken, userId) => {
        if (userId === "user-a") {
          hookAStarted.resolve();
          await finishHookA.promise;
          return;
        }
        authStateDuringHookB = authState.user;
        hookBStarted.resolve();
        await finishHookB.promise;
      },
    });

    authState.accessToken = { token: "prior-a", expiresAt: Date.now() + 9000 };
    authState.user = { id: "user-a", email: "user-a@example.test" };

    const signInA = invoke(AuthContracts.signIn, {
      email: "user-a@example.test",
      password: "secret",
    });
    await hookAStarted.promise;

    const signInB = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "secret",
    });
    await hookBStarted.promise;
    expect(authStateDuringHookB).toBeNull();

    finishHookA.resolve();
    await expect(signInA).rejects.toThrow("Sign-in superseded");

    finishHookB.resolve();
    const resultB = await signInB;

    expect(resultB.userId).toBe("user-b");
    expect(authState.user?.id).toBe("user-b");
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-b");
  });

  it("coalesces concurrent getSession refreshes and holds online publication until onAuthenticated finishes", async () => {
    const hookStarted = makeDeferred();
    const finishHook = makeDeferred();
    const onAuthenticated = vi.fn(async () => {
      hookStarted.resolve();
      await finishHook.promise;
    });
    const { authState, fetchFn, invoke } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
      },
      onAuthenticated,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-refreshed",
        userId: "user-2",
      }),
    });

    const firstCall = invoke(AuthContracts.getSession, {});
    await hookStarted.promise;
    let secondSettled = false;
    const secondCall = invoke(AuthContracts.getSession, {}).then((response) => {
      secondSettled = true;
      return response;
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

  it("returns refreshed false from refreshIfNeeded during signIn, getSession, or signOut", async () => {
    const signInHookStarted = makeDeferred();
    const finishSignInHook = makeDeferred();
    const hSignIn = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      onAuthenticated: async () => {
        signInHookStarted.resolve();
        await finishSignInHook.promise;
      },
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-1",
        userId: "user-1",
      }),
    });

    const signInPromise = hSignIn.invoke(AuthContracts.signIn, {
      email: "user-1@example.test",
      password: "secret",
    });
    await signInHookStarted.promise;
    expect(await hSignIn.invoke(AuthContracts.refreshIfNeeded, {})).toEqual({
      refreshed: false,
    });
    expect(hSignIn.fetchFn).toHaveBeenCalledTimes(1);
    finishSignInHook.resolve();
    await signInPromise;

    const getSessionStarted = makeDeferred();
    const finishGetSession = makeDeferred();
    const hGetSession = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      onAuthenticated: async () => {
        getSessionStarted.resolve();
        await finishGetSession.promise;
      },
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-2",
        userId: "user-2",
      }),
    });
    const getSessionPromise = hGetSession.invoke(AuthContracts.getSession, {});
    await getSessionStarted.promise;
    expect(await hGetSession.invoke(AuthContracts.refreshIfNeeded, {})).toEqual(
      { refreshed: false },
    );
    expect(hGetSession.fetchFn).toHaveBeenCalledTimes(1);
    finishGetSession.resolve();
    await getSessionPromise;

    const signOutStarted = makeDeferred();
    const finishSignOut = makeDeferred();
    const hSignOut = makeAuthHarness({
      keychainEntries: { [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh" },
      onSignedOut: async () => {
        signOutStarted.resolve();
        await finishSignOut.promise;
      },
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-stale",
        userId: "user-1",
      }),
    });
    hSignOut.authState.accessToken = {
      token: "expiring",
      expiresAt: Date.now() - 1000,
    };
    hSignOut.authState.user = { id: "user-1", email: "user-1@example.test" };

    const signOutPromise = hSignOut.invoke(AuthContracts.signOut, {});
    await signOutStarted.promise;
    expect(await hSignOut.invoke(AuthContracts.refreshIfNeeded, {})).toEqual({
      refreshed: false,
    });
    expect(hSignOut.fetchFn).not.toHaveBeenCalled();
    finishSignOut.resolve();
    await signOutPromise;
  });

  it("clears inFlightSignIn on signOut so a subsequent getSession does not block on a slow superseded signIn", async () => {
    const fetchStarted = makeDeferred();
    const finishStaleFetch = makeDeferred();
    const { invoke } = makeAuthHarness({
      fetchFn: async () => {
        fetchStarted.resolve();
        await finishStaleFetch.promise;
        return {
          ok: true,
          json: async () => {
            return makeOkTokenResponse({
              accessToken: "access-stale",
              userId: "user-a",
            }).body;
          },
        };
      },
    });

    const slowSignIn = invoke(AuthContracts.signIn, {
      email: "user-a@example.test",
      password: "secret",
    });
    await fetchStarted.promise;

    await invoke(AuthContracts.signOut, {});

    // Must resolve immediately without waiting for finishStaleFetch.
    const session = await invoke(AuthContracts.getSession, {});
    expect(session).toEqual({ session: null });

    finishStaleFetch.resolve();
    await expect(slowSignIn).rejects.toThrow("Sign-in superseded");
  });
});
