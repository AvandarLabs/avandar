/*
 * Keychain serialization, delete-failure resilience, and SQLite rollback tests
 * for registerAuthHandlers.
 */

import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import {
  CACHED_SESSION_KEYCHAIN_KEY,
  makeAuthHarness,
  makeDeferred,
  makeInMemoryKeychain,
  makeOkTokenResponse,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

describe("registerAuthHandlers keychain serialization and rollback", () => {
  it("still runs onSignedOut when keychain.delete rejects during signOut", async () => {
    const onSignedOut = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh-token",
        [CACHED_SESSION_KEYCHAIN_KEY]: "{}",
      },
      onDelete: (key) => {
        if (key === STORED_REFRESH_KEYCHAIN_KEY) {
          throw new Error("keychain locked");
        }
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      onSignedOut,
    });
    authState.user = { id: "user-1", email: "user-1@example.test" };

    await expect(invoke(AuthContracts.signOut, {})).rejects.toThrow(
      "keychain locked",
    );
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(authState.user).toBeNull();
    expect(store.has(CACHED_SESSION_KEYCHAIN_KEY)).toBe(false);
  });

  it("prevents a slow signIn keychain.set from resurrecting tokens after signOut", async () => {
    const slowSetStarted = makeDeferred();
    const finishSlowSet = makeDeferred();
    let blockFirstSet = true;
    const { keychain, store } = makeInMemoryKeychain({
      onSet: async (key) => {
        if (blockFirstSet && key === STORED_REFRESH_KEYCHAIN_KEY) {
          blockFirstSet = false;
          slowSetStarted.resolve();
          await finishSlowSet.promise;
        }
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-a",
        userId: "user-a",
      }),
    });

    const slowSignIn = invoke(AuthContracts.signIn, {
      email: "user-a@example.test",
      password: "secret",
    });
    await slowSetStarted.promise;
    const signOutDuringSet = invoke(AuthContracts.signOut, {});
    finishSlowSet.resolve();

    await expect(slowSignIn).rejects.toThrow("Sign-in superseded");
    await signOutDuringSet;
    expect(store.size).toBe(0);
    expect(authState.user).toBeNull();
  });

  it("prevents a slow signOut keychain.delete from deleting a subsequent signIn B's tokens", async () => {
    const slowDeleteStarted = makeDeferred();
    const finishSlowDelete = makeDeferred();
    let blockFirstDelete = true;
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "old-refresh-a",
        [CACHED_SESSION_KEYCHAIN_KEY]: "old-cache-a",
      },
      onDelete: async (key) => {
        if (blockFirstDelete && key === STORED_REFRESH_KEYCHAIN_KEY) {
          blockFirstDelete = false;
          slowDeleteStarted.resolve();
          await finishSlowDelete.promise;
        }
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-b",
        userId: "user-b",
      }),
    });

    const slowSignOut = invoke(AuthContracts.signOut, {});
    await slowDeleteStarted.promise;
    const signInB = invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "secret",
    });
    finishSlowDelete.resolve();

    await Promise.all([slowSignOut, signInB]);
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-b");
    expect(authState.user?.id).toBe("user-b");
  });

  it("rolls back SQLite via onSignedOut when keychain persistence fails after onAuthenticated", async () => {
    const onAuthenticated = vi.fn();
    const onSignedOut = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({
      onSet: () => {
        throw new Error("keychain write denied");
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      onAuthenticated,
      onSignedOut,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-b",
        userId: "user-b",
      }),
    });

    await expect(
      invoke(AuthContracts.signIn, {
        email: "user-b@example.test",
        password: "secret",
      }),
    ).rejects.toThrow("keychain write denied");

    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(authState.user).toBeNull();
  });

  it("still deletes both keychain keys when signOut overlaps a concurrent failing signIn during set or delete", async () => {
    // Case 1: prior keychain.set is pending, signOut runs, then signIn fails.
    const slowSetStarted = makeDeferred();
    const finishSlowSet = makeDeferred();
    let blockFirstSet = true;
    const kc1 = makeInMemoryKeychain({
      onSet: async (key) => {
        if (blockFirstSet && key === STORED_REFRESH_KEYCHAIN_KEY) {
          blockFirstSet = false;
          slowSetStarted.resolve();
          await finishSlowSet.promise;
        }
      },
    });
    let callCount1 = 0;
    const h1 = makeAuthHarness({
      keychain: kc1.keychain,
      store: kc1.store,
      fetchFn: async () => {
        callCount1 += 1;
        if (callCount1 === 1) {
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

    const slowSignIn = h1.invoke(AuthContracts.signIn, {
      email: "user-a@example.test",
      password: "secret",
    });
    await slowSetStarted.promise;
    const signOut1 = h1.invoke(AuthContracts.signOut, {});
    const failingSignIn1 = h1.invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "wrong",
    });
    finishSlowSet.resolve();

    await expect(slowSignIn).rejects.toThrow("Sign-in superseded");
    await expect(failingSignIn1).rejects.toThrow("Sign-in failed");
    await signOut1;
    expect(kc1.store.size).toBe(0);
    expect(await h1.invoke(AuthContracts.getSession, {})).toEqual({
      session: null,
    });

    // Case 2: mid-delete, a concurrent failing signIn bumps generation.
    const slowDeleteStarted = makeDeferred();
    const finishSlowDelete = makeDeferred();
    let blockFirstDelete = true;
    const kc2 = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "old-refresh",
        [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify({
          accessToken: "old-access",
          accessTokenExpiresAt: Date.now() + 60_000,
          userId: "user-a",
          email: "user-a@example.test",
        }),
      },
      onDelete: async (key) => {
        if (blockFirstDelete && key === STORED_REFRESH_KEYCHAIN_KEY) {
          blockFirstDelete = false;
          slowDeleteStarted.resolve();
          await finishSlowDelete.promise;
        }
      },
    });
    const h2 = makeAuthHarness({
      keychain: kc2.keychain,
      store: kc2.store,
      tokenResponse: { ok: false },
    });

    const signOut2 = h2.invoke(AuthContracts.signOut, {});
    await slowDeleteStarted.promise;
    const failingSignIn2 = h2.invoke(AuthContracts.signIn, {
      email: "user-b@example.test",
      password: "wrong",
    });
    finishSlowDelete.resolve();

    await expect(failingSignIn2).rejects.toThrow("Sign-in failed");
    await signOut2;
    expect(kc2.store.size).toBe(0);
    expect(await h2.invoke(AuthContracts.getSession, {})).toEqual({
      session: null,
    });
  });

  it("awaits queued keychain deletion before rejecting when onSignedOut throws", async () => {
    const deleteStarted = makeDeferred();
    const deleteGate = makeDeferred();
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "stored-refresh",
        [CACHED_SESSION_KEYCHAIN_KEY]: "stored-cache",
      },
      onDelete: async (key) => {
        if (key === STORED_REFRESH_KEYCHAIN_KEY) {
          deleteStarted.resolve();
          await deleteGate.promise;
        }
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      onSignedOut: () => {
        throw new Error("sqlite busy");
      },
    });
    authState.user = { id: "user-1", email: "user-1@example.test" };

    let settled = false;
    const pending = invoke(AuthContracts.signOut, {});
    const tracked = pending.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    await deleteStarted.promise;
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(settled).toBe(false);

    deleteGate.resolve();
    await tracked;
    await expect(pending).rejects.toThrow("sqlite busy");
    expect(store.size).toBe(0);
    expect(authState.user).toBeNull();
  });

  it("cleans up both keychain keys and rolls back SQLite on partial keychain write failure", async () => {
    const onSignedOut = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({
      onSet: (key) => {
        if (key === CACHED_SESSION_KEYCHAIN_KEY) {
          throw new Error("cache write failed");
        }
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      onSignedOut,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-b",
        userId: "user-b",
      }),
    });

    await expect(
      invoke(AuthContracts.signIn, {
        email: "user-b@example.test",
        password: "secret",
      }),
    ).rejects.toThrow("cache write failed");

    expect(store.size).toBe(0);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(authState.user).toBeNull();
  });

  it("completes later keychain set and delete after a rejected set and delete", async () => {
    let failSetOnce = true;
    let failDeleteOnce = true;
    const { keychain, store } = makeInMemoryKeychain({
      onSet: (key) => {
        if (failSetOnce && key === STORED_REFRESH_KEYCHAIN_KEY) {
          failSetOnce = false;
          throw new Error("transient set error");
        }
      },
      onDelete: (key) => {
        if (failDeleteOnce && key === STORED_REFRESH_KEYCHAIN_KEY) {
          failDeleteOnce = false;
          throw new Error("transient delete error");
        }
      },
    });
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-ok",
        userId: "user-ok",
      }),
    });

    await expect(
      invoke(AuthContracts.signIn, {
        email: "user-ok@example.test",
        password: "secret",
      }),
    ).rejects.toThrow("transient set error");

    const signedIn = await invoke(AuthContracts.signIn, {
      email: "user-ok@example.test",
      password: "secret",
    });
    expect(signedIn.userId).toBe("user-ok");
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-ok");

    await expect(invoke(AuthContracts.signOut, {})).rejects.toThrow(
      "transient delete error",
    );

    const signedInAgain = await invoke(AuthContracts.signIn, {
      email: "user-ok@example.test",
      password: "secret",
    });
    expect(signedInAgain.userId).toBe("user-ok");
    expect(authState.user?.id).toBe("user-ok");
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-ok");
  });
});
