/*
 * Unit tests for mandatory authenticated session preparation before token
 * persistence and authState publication in desktop auth handlers.
 */

import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import { AuthSessionCommitHelpers } from "../AuthSessionCommitHelpers";
import {
  CACHED_SESSION_KEYCHAIN_KEY,
  makeAuthHarness,
  makeCommitContext,
  makeDeferred,
  makeInMemoryKeychain,
  makeOkTokenResponse,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

describe("commitAuthenticatedSession mandatory preparation", () => {
  it("rejects without persisting tokens, calling onAuthenticated, or publishing authState when preparation rejects", async () => {
    const keychainSet = vi.fn();
    const { context, authState, store } = makeCommitContext({
      onSet: keychainSet,
    });
    const onPrepareAuthenticatedSession = vi.fn(async () => {
      throw new Error("sqlite busy");
    });
    const onAuthenticated = vi.fn();
    const onSignedOut = vi.fn();

    await expect(
      AuthSessionCommitHelpers.commitAuthenticatedSession({
        context,
        hooks: {
          onPrepareAuthenticatedSession,
          onAuthenticated,
          onSignedOut,
        },
        data: makeOkTokenResponse({
          accessToken: "access-1",
          userId: "user-1",
        }).body,
        isCurrent: () => {
          return true;
        },
      }),
    ).rejects.toThrow("sqlite busy");

    expect(onPrepareAuthenticatedSession).toHaveBeenCalledTimes(1);
    expect(onPrepareAuthenticatedSession).toHaveBeenCalledWith(
      "user-1",
      expect.any(Function),
    );
    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(onSignedOut).not.toHaveBeenCalled();
    expect(keychainSet).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
  });

  it("rejects without persisting tokens, calling hooks, or publishing authState when user id is blank", async () => {
    const keychainSet = vi.fn();
    const { context, authState, store } = makeCommitContext({
      onSet: keychainSet,
    });
    const onPrepareAuthenticatedSession = vi.fn();
    const onAuthenticated = vi.fn();

    await expect(
      AuthSessionCommitHelpers.commitAuthenticatedSession({
        context,
        hooks: {
          onPrepareAuthenticatedSession,
          onAuthenticated,
        },
        data: makeOkTokenResponse({
          accessToken: "access-blank",
          userId: "   ",
        }).body,
        isCurrent: () => {
          return true;
        },
      }),
    ).rejects.toThrow(
      "Authenticated session preparation failed: missing user id",
    );

    expect(onPrepareAuthenticatedSession).not.toHaveBeenCalled();
    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(keychainSet).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
  });

  it("returns uncommitted without running hooks or persisting when isCurrent is false before preparation", async () => {
    const keychainSet = vi.fn();
    const { context, authState, store } = makeCommitContext({
      onSet: keychainSet,
    });
    const onPrepareAuthenticatedSession = vi.fn();
    const onAuthenticated = vi.fn();

    const result = await AuthSessionCommitHelpers.commitAuthenticatedSession({
      context,
      hooks: {
        onPrepareAuthenticatedSession,
        onAuthenticated,
      },
      data: makeOkTokenResponse({
        accessToken: "access-stale",
        userId: "user-1",
      }).body,
      isCurrent: () => {
        return false;
      },
    });

    expect(result.committed).toBe(false);
    expect(onPrepareAuthenticatedSession).not.toHaveBeenCalled();
    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(keychainSet).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
  });

  it("returns uncommitted without calling onAuthenticated or persisting when superseded during preparation", async () => {
    const keychainSet = vi.fn();
    const { context, authState, store } = makeCommitContext({
      onSet: keychainSet,
    });
    const prepareStarted = makeDeferred();
    const finishPrepare = makeDeferred();
    let current = true;
    const onPrepareAuthenticatedSession = vi.fn(async () => {
      prepareStarted.resolve();
      await finishPrepare.promise;
    });
    const onAuthenticated = vi.fn();

    const commitPromise = AuthSessionCommitHelpers.commitAuthenticatedSession({
      context,
      hooks: {
        onPrepareAuthenticatedSession,
        onAuthenticated,
      },
      data: makeOkTokenResponse({
        accessToken: "access-stale",
        userId: "user-1",
      }).body,
      isCurrent: () => {
        return current;
      },
    });

    await prepareStarted.promise;
    current = false;
    finishPrepare.resolve();

    const result = await commitPromise;
    expect(result.committed).toBe(false);
    expect(onPrepareAuthenticatedSession).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(keychainSet).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
  });

  it("persists tokens and publishes authState when preparation succeeds as a same-owner no-op", async () => {
    const events: string[] = [];
    const { context, authState, store } = makeCommitContext({
      onSet: (key) => {
        events.push(`keychain:${key}`);
      },
    });
    const onPrepareAuthenticatedSession = vi.fn((userId: string) => {
      events.push(`prepare:${userId}`);
    });
    const onAuthenticated = vi.fn(() => {
      events.push("authenticated");
    });

    const result = await AuthSessionCommitHelpers.commitAuthenticatedSession({
      context,
      hooks: {
        onPrepareAuthenticatedSession,
        onAuthenticated,
      },
      data: makeOkTokenResponse({
        accessToken: "access-1",
        userId: "user-1",
      }).body,
      isCurrent: () => {
        return true;
      },
    });

    expect(result.committed).toBe(true);
    expect(events).toEqual([
      "prepare:user-1",
      "authenticated",
      `keychain:${STORED_REFRESH_KEYCHAIN_KEY}`,
      `keychain:${CACHED_SESSION_KEYCHAIN_KEY}`,
    ]);
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-1");
    expect(store.has(CACHED_SESSION_KEYCHAIN_KEY)).toBe(true);
    expect(authState.accessToken?.token).toBe("access-1");
    expect(authState.user?.id).toBe("user-1");
  });

  it("persists tokens and publishes authState when optional onAuthenticated rejects after preparation succeeds", async () => {
    const { context, authState, store } = makeCommitContext();
    const onPrepareAuthenticatedSession = vi.fn();
    const onAuthenticated = vi.fn(async () => {
      throw new Error("bootstrap offline");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const result = await AuthSessionCommitHelpers.commitAuthenticatedSession({
        context,
        hooks: {
          onPrepareAuthenticatedSession,
          onAuthenticated,
        },
        data: makeOkTokenResponse({
          accessToken: "access-1",
          userId: "user-1",
        }).body,
        isCurrent: () => {
          return true;
        },
      });

      expect(result.committed).toBe(true);
      expect(onPrepareAuthenticatedSession).toHaveBeenCalledTimes(1);
      expect(onAuthenticated).toHaveBeenCalledTimes(1);
      expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-1");
      expect(store.has(CACHED_SESSION_KEYCHAIN_KEY)).toBe(true);
      expect(authState.accessToken?.token).toBe("access-1");
      expect(authState.user?.id).toBe("user-1");
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe("registerAuthHandlers session preparation boundary", () => {
  it("blocks signIn persistence and authState publication when onPrepareAuthenticatedSession throws", async () => {
    const keychainSet = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({ onSet: keychainSet });
    const onAuthenticated = vi.fn();
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      onPrepareAuthenticatedSession: () => {
        throw new Error("mirror clear failed");
      },
      onAuthenticated,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-sign-in",
        userId: "user-1",
      }),
    });

    await expect(
      invoke(AuthContracts.signIn, {
        email: "user-1@example.test",
        password: "secret",
      }),
    ).rejects.toThrow("mirror clear failed");

    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(keychainSet).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
  });

  it("blocks online getSession persistence and authState publication when onPrepareAuthenticatedSession rejects", async () => {
    const keychainSet = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({
      initialEntries: {
        [STORED_REFRESH_KEYCHAIN_KEY]: "prior-refresh-token",
      },
      onSet: keychainSet,
    });
    const onAuthenticated = vi.fn();
    const { authState, invoke } = makeAuthHarness({
      keychain,
      store,
      onPrepareAuthenticatedSession: async () => {
        throw new Error("mirror clear failed");
      },
      onAuthenticated,
      tokenResponse: makeOkTokenResponse({
        accessToken: "access-refreshed",
        userId: "user-2",
      }),
    });

    await expect(invoke(AuthContracts.getSession, {})).rejects.toThrow(
      "mirror clear failed",
    );

    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(keychainSet).not.toHaveBeenCalled();
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("prior-refresh-token");
    expect(store.has(CACHED_SESSION_KEYCHAIN_KEY)).toBe(false);
    expect(authState.accessToken).toBeNull();
    expect(authState.user).toBeNull();
  });

  it("completes signIn and persists tokens when preparation succeeds as a same-owner no-op and onAuthenticated throws", async () => {
    const onPrepareAuthenticatedSession = vi.fn();
    const onAuthenticated = vi.fn(async () => {
      throw new Error("bootstrap error");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { authState, store, invoke } = makeAuthHarness({
        onPrepareAuthenticatedSession,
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
      expect(onPrepareAuthenticatedSession).toHaveBeenCalledWith(
        "user-1",
        expect.any(Function),
      );
      expect(onAuthenticated).toHaveBeenCalledTimes(1);
      expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-1");
      expect(store.has(CACHED_SESSION_KEYCHAIN_KEY)).toBe(true);
      expect(authState.user?.id).toBe("user-1");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("completes online getSession and persists tokens when preparation succeeds as a same-owner no-op and onAuthenticated throws", async () => {
    const onPrepareAuthenticatedSession = vi.fn();
    const onAuthenticated = vi.fn(async () => {
      throw new Error("bootstrap error");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { authState, store, invoke } = makeAuthHarness({
        keychainEntries: {
          [STORED_REFRESH_KEYCHAIN_KEY]: "prior-refresh-token",
        },
        onPrepareAuthenticatedSession,
        onAuthenticated,
        tokenResponse: makeOkTokenResponse({
          accessToken: "access-refreshed",
          userId: "user-2",
        }),
      });

      const result = await invoke(AuthContracts.getSession, {});

      expect(result.session?.mode).toBe("online");
      expect(result.session?.userId).toBe("user-2");
      expect(onPrepareAuthenticatedSession).toHaveBeenCalledWith(
        "user-2",
        expect.any(Function),
      );
      expect(onAuthenticated).toHaveBeenCalledTimes(1);
      expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-2");
      expect(store.has(CACHED_SESSION_KEYCHAIN_KEY)).toBe(true);
      expect(authState.user?.id).toBe("user-2");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
