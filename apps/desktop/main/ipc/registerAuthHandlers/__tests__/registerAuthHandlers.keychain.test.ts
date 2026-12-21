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
});
