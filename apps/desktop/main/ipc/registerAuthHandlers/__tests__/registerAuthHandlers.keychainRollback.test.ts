/*
 * Keychain mid-write supersession rollback and blank cached userId validation
 * tests for registerAuthHandlers.
 */

import { describe, expect, it } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import {
  CACHED_SESSION_KEYCHAIN_KEY,
  makeAuthHarness,
  makeDeferred,
  makeInMemoryKeychain,
  makeOkTokenResponse,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

const PRIOR_ACCOUNT_X_CACHE = JSON.stringify({
  accessToken: "access-x",
  accessTokenExpiresAt: Date.now() + 60_000,
  userId: "user-x",
  email: "user-x@example.test",
});

describe("registerAuthHandlers mid-write keychain rollback", () => {
  it("rolls back keychain when signIn A is superseded on set(REFRESH) by a failing signIn B", async () => {
    const setStarted = makeDeferred();
    const finishSet = makeDeferred();
    let blockRefreshSet = true;
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "refresh-user-x",
        [CACHED_SESSION_KEYCHAIN_KEY]: PRIOR_ACCOUNT_X_CACHE,
      },
      onSet: async (key) => {
        if (blockRefreshSet && key === STORED_REFRESH_KEYCHAIN_KEY) {
          blockRefreshSet = false;
          setStarted.resolve();
          await finishSet.promise;
        }
      },
    });
    let callCount = 0;
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      fetchFn: async () => {
        callCount += 1;
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => {
              return makeOkTokenResponse({
                accessToken: "access-a",
                userId: "user-a",
              }).body;
            },
          };
        }
        return {
          ok: false,
          json: async () => {
            return undefined;
          },
        };
      },
    });

    const signInA = invoke(AuthContracts.signIn, {
      email: "user-a@example.test",
      password: "secret",
    });
    await setStarted.promise;

    const failingSignInB = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "wrong",
    });
    finishSet.resolve();

    await expect(signInA).rejects.toThrow("Sign-in superseded");
    await expect(failingSignInB).rejects.toThrow("Sign-in failed");
    expect(store.size).toBe(0);
    expect(authState.user).toBeNull();
    expect(await invoke(AuthContracts.getSession, {})).toEqual({
      session: null,
    });
  });

  it("rolls back keychain when signIn A is superseded on set(CACHED) by a failing signIn B", async () => {
    const setStarted = makeDeferred();
    const finishSet = makeDeferred();
    let blockCachedSet = true;
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "refresh-user-x",
        [CACHED_SESSION_KEYCHAIN_KEY]: PRIOR_ACCOUNT_X_CACHE,
      },
      onSet: async (key) => {
        if (blockCachedSet && key === CACHED_SESSION_KEYCHAIN_KEY) {
          blockCachedSet = false;
          setStarted.resolve();
          await finishSet.promise;
        }
      },
    });
    let callCount = 0;
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      fetchFn: async () => {
        callCount += 1;
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => {
              return makeOkTokenResponse({
                accessToken: "access-a",
                userId: "user-a",
              }).body;
            },
          };
        }
        return {
          ok: false,
          json: async () => {
            return undefined;
          },
        };
      },
    });

    const signInA = invoke(AuthContracts.signIn, {
      email: "user-a@example.test",
      password: "secret",
    });
    await setStarted.promise;

    const failingSignInB = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "wrong",
    });
    finishSet.resolve();

    await expect(signInA).rejects.toThrow("Sign-in superseded");
    await expect(failingSignInB).rejects.toThrow("Sign-in failed");
    expect(store.size).toBe(0);
    expect(authState.user).toBeNull();
    expect(await invoke(AuthContracts.getSession, {})).toEqual({
      session: null,
    });
  });

  it("persists succeeding signIn B tokens intact after rolling back superseded signIn A on set(REFRESH)", async () => {
    const setStarted = makeDeferred();
    const finishSet = makeDeferred();
    let blockFirstRefreshSet = true;
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "refresh-user-x",
        [CACHED_SESSION_KEYCHAIN_KEY]: PRIOR_ACCOUNT_X_CACHE,
      },
      onSet: async (key) => {
        if (blockFirstRefreshSet && key === STORED_REFRESH_KEYCHAIN_KEY) {
          blockFirstRefreshSet = false;
          setStarted.resolve();
          await finishSet.promise;
        }
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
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
    });

    const signInA = invoke(AuthContracts.signIn, {
      email: "user-a@example.test",
      password: "secret",
    });
    await setStarted.promise;

    const signInB = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "secret",
    });
    finishSet.resolve();

    await expect(signInA).rejects.toThrow("Sign-in superseded");
    const resultB = await signInB;

    expect(resultB.userId).toBe("user-b");
    expect(authState.user?.id).toBe("user-b");
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-b");
    const cachedRaw = store.get(CACHED_SESSION_KEYCHAIN_KEY);
    expect(cachedRaw).toBeDefined();
    expect(JSON.parse(cachedRaw!).userId).toBe("user-b");
  });

  it("returns null session when offline cached userId is blank whitespace", async () => {
    const { authState, invoke } = makeAuthHarness({
      keychainEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
        [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify({
          accessToken: "cached-access",
          accessTokenExpiresAt: Date.now() + 60_000,
          userId: "   ",
          email: "blank@example.test",
        }),
      },
      tokenResponse: { ok: false },
    });

    expect(await invoke(AuthContracts.getSession, {})).toEqual({
      session: null,
    });
    expect(authState.user).toBeNull();
  });
});
