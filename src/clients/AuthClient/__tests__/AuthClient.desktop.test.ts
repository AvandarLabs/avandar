// @vitest-environment happy-dom
/**
 * Desktop routing, subscription unlinking, missing-provider safety, and IPC
 * timeout unit tests for `AuthClient`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { AuthClient } from "../AuthClient";
import type {
  AuthChangeReason,
  AuthProvider,
  Session as PlatformSession,
} from "$/platform/types/AuthProvider.types";
import type { PlatformImpls } from "@/config/platform/PlatformProvider/PlatformProvider";

const platformState = vi.hoisted(() => {
  return { isDesktop: true };
});

const webAuthMocks = vi.hoisted(() => {
  return {
    db: vi.fn(),
    getSession: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        webAuthMocks.db();
        return { auth: webAuthMocks };
      },
    },
  };
});

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return platformState.isDesktop;
    },
  };
});

function _makeSession(options: {
  email: string;
  userId?: string;
  accessToken?: string;
}): PlatformSession {
  const { email, userId = "user-1", accessToken = "access-1" } = options;
  return {
    userId,
    email,
    accessToken,
    accessTokenExpiresAt: Date.now() + 3_600_000,
    mode: "online",
  };
}

type FakeAuthProvider = AuthProvider & {
  emitAuthChange: (
    options: Readonly<{
      session: PlatformSession | undefined;
      reason?: AuthChangeReason;
    }>,
  ) => void;
  getListenerCount: () => number;
  unsubscribeSpy: ReturnType<typeof vi.fn>;
};

function _createFakeProvider(
  session: PlatformSession | undefined,
): FakeAuthProvider {
  const listeners = new Set<
    (
      nextSession: PlatformSession | undefined,
      reason?: AuthChangeReason,
    ) => void
  >();
  const unsubscribeSpy = vi.fn();
  let current = session;
  const emitAuthChange: FakeAuthProvider["emitAuthChange"] = (options) => {
    current = options.session;
    listeners.forEach((cb) => {
      cb(options.session, options.reason);
    });
  };
  return {
    emitAuthChange,
    getListenerCount: () => {
      return listeners.size;
    },
    unsubscribeSpy,
    getSession: vi.fn(async () => {
      return current;
    }),
    signIn: vi.fn(async (credentials) => {
      if (credentials.kind !== "password") {
        throw new Error("only password sign-in supported in test");
      }
      const nextSession = _makeSession({ email: credentials.email });
      emitAuthChange({ session: nextSession, reason: "signed-in" });
      return nextSession;
    }),
    signOut: vi.fn(async () => {
      emitAuthChange({ session: undefined, reason: "signed-out" });
    }),
    refreshIfNeeded: vi.fn(async () => {}),
    onAuthChange: (callback) => {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
        unsubscribeSpy();
      };
    },
  };
}

function _installProvider(authProvider: AuthProvider): void {
  PlatformRegistry.setImpls(
    createPartialDoubleForTest<PlatformImpls>({ authProvider }),
  );
}

describe("AuthClient desktop routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platformState.isDesktop = true;
    AuthClient.resetManualSignOut();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    __setIpcBridgeForTests(undefined);
    delete document.documentElement.dataset.avaPlatform;
    PlatformRegistry.resetForTests();
    JobSession.__resetForTests();
  });

  it("getCurrentSession returns undefined when keychain is empty", async () => {
    _installProvider(_createFakeProvider(undefined));
    await expect(AuthClient.getCurrentSession()).resolves.toBeUndefined();
  });

  it("getCurrentSession returns a Supabase-shaped session when keychain has one", async () => {
    const platformSession = _makeSession({
      email: "pablo@avandarlabs.com",
      userId: "user-42",
      accessToken: "tok-abc",
    });
    _installProvider(_createFakeProvider(platformSession));
    const session = await AuthClient.getCurrentSession();
    expect(session?.access_token).toBe("tok-abc");
    expect(session?.user.id).toBe("user-42");
    expect(session?.user.email).toBe("pablo@avandarlabs.com");
  });

  it("signIn routes through the keychain-backed AuthProvider", async () => {
    const provider = _createFakeProvider(undefined);
    _installProvider(provider);
    const { user, session } = await AuthClient.signIn({
      email: "demo@avandarlabs.com",
      password: "hunter2",
    });
    expect(provider.signIn).toHaveBeenCalledWith({
      kind: "password",
      email: "demo@avandarlabs.com",
      password: "hunter2",
    });
    expect(user.email).toBe("demo@avandarlabs.com");
    expect(session.access_token).toBe("access-1");
  });

  it("signOut calls the AuthProvider and emits SIGNED_OUT", async () => {
    const provider = _createFakeProvider(
      _makeSession({ email: "e", userId: "u" }),
    );
    _installProvider(provider);
    const events: Array<{ event: string; signed: boolean }> = [];
    const sub = AuthClient.onAuthStateChange((event, sess) => {
      events.push({ event, signed: sess !== null });
    });
    await AuthClient.signOut();
    sub.unsubscribe();
    expect(provider.signOut).toHaveBeenCalled();
    expect(events.at(-1)).toEqual({ event: "SIGNED_OUT", signed: false });
  });

  it("routes subscription and session read to desktop when Electrobun ID precedes marker", async () => {
    platformState.isDesktop = false;
    vi.stubGlobal("__electrobunWebviewId", 1);
    const provider = _createFakeProvider(undefined);
    _installProvider(provider);

    const sub = AuthClient.onAuthStateChange(() => {});
    const read = await AuthClient.readSessionForAuth();
    sub.unsubscribe();

    expect(read).toEqual({ kind: "known", session: undefined });
    expect(webAuthMocks.db).not.toHaveBeenCalled();
    expect(provider.unsubscribeSpy).toHaveBeenCalledOnce();
  });

  it("unlinks the desktop provider subscription only when the last listener leaves", () => {
    const provider = _createFakeProvider(undefined);
    _installProvider(provider);

    const first = AuthClient.onAuthStateChange(() => {});
    const second = AuthClient.onAuthStateChange(() => {});
    expect(provider.getListenerCount()).toBe(1);

    first.unsubscribe();
    expect(provider.getListenerCount()).toBe(1);
    expect(provider.unsubscribeSpy).not.toHaveBeenCalled();

    second.unsubscribe();
    expect(provider.getListenerCount()).toBe(0);
    expect(provider.unsubscribeSpy).toHaveBeenCalledOnce();
  });

  it("emits TOKEN_REFRESHED when desktop authProvider signals token-refreshed", () => {
    const platformSession = _makeSession({
      email: "pablo@avandarlabs.com",
      userId: "user-42",
      accessToken: "refreshed-tok",
    });
    const provider = _createFakeProvider(platformSession);
    _installProvider(provider);
    const events: Array<{ event: string; accessToken: string | undefined }> =
      [];
    const sub = AuthClient.onAuthStateChange((event, sess) => {
      events.push({ event, accessToken: sess?.access_token });
    });

    try {
      provider.emitAuthChange({
        session: platformSession,
        reason: "signed-in",
      });
      provider.emitAuthChange({ session: platformSession });
      provider.emitAuthChange({
        session: platformSession,
        reason: "token-refreshed",
      });
      provider.emitAuthChange({ session: undefined, reason: "signed-out" });
    } finally {
      sub.unsubscribe();
    }

    expect(events).toEqual([
      { event: "SIGNED_IN", accessToken: "refreshed-tok" },
      { event: "SIGNED_IN", accessToken: "refreshed-tok" },
      { event: "TOKEN_REFRESHED", accessToken: "refreshed-tok" },
      { event: "SIGNED_OUT", accessToken: undefined },
    ]);
  });

  it("detaches provider listener on last unsubscribe, recovers from subscribe throw, and snapshots listeners", () => {
    const session = _makeSession({
      email: "pablo@avandarlabs.com",
      userId: "user-42",
      accessToken: "tok",
    });
    const firstProvider = _createFakeProvider(session);
    _installProvider(firstProvider);
    const lateListener = vi.fn();
    let lateSub: { unsubscribe: () => void } | undefined;
    const firstSub = AuthClient.onAuthStateChange(() => {
      lateSub = AuthClient.onAuthStateChange(lateListener);
    });
    expect(firstProvider.getListenerCount()).toBe(1);
    firstProvider.emitAuthChange({ session, reason: "token-refreshed" });
    expect(lateListener).not.toHaveBeenCalled();

    firstSub.unsubscribe();
    expect(firstProvider.getListenerCount()).toBe(1);
    lateSub?.unsubscribe();
    expect(firstProvider.getListenerCount()).toBe(0);

    const flakyBase = _createFakeProvider(session);
    let shouldThrow = true;
    const flakyProvider: FakeAuthProvider = {
      ...flakyBase,
      onAuthChange: (cb) => {
        if (shouldThrow) {
          shouldThrow = false;
          throw new Error("subscribe failed");
        }
        return flakyBase.onAuthChange(cb);
      },
    };
    const firstSubAgain = AuthClient.onAuthStateChange(vi.fn());
    _installProvider(flakyProvider);
    expect(() => {
      AuthClient.onAuthStateChange(vi.fn());
    }).toThrow("subscribe failed");
    expect(firstProvider.getListenerCount()).toBe(0);

    const recoveredListener = vi.fn();
    const recoveredSub = AuthClient.onAuthStateChange(recoveredListener);
    try {
      flakyProvider.emitAuthChange({ session, reason: "token-refreshed" });
    } finally {
      firstSubAgain.unsubscribe();
      recoveredSub.unsubscribe();
    }
    expect(recoveredListener).toHaveBeenCalledTimes(1);
    expect(flakyProvider.getListenerCount()).toBe(0);
  });

  it("never calls web auth when PlatformProvider is missing on a desktop host", async () => {
    platformState.isDesktop = false;
    vi.stubGlobal("__electrobunWebviewId", 1);
    PlatformRegistry.resetForTests();

    const sub = AuthClient.onAuthStateChange(() => {});
    const read = await AuthClient.readSessionForAuth();
    sub.unsubscribe();

    expect(read).toEqual({ kind: "unavailable" });
    expect(webAuthMocks.db).not.toHaveBeenCalled();
  });

  it("bounds lost desktop auth IPC replies and cleans up the bridge listener", async () => {
    vi.useFakeTimers();
    const removeListener = vi.fn();
    __setIpcBridgeForTests({
      send: vi.fn(),
      once: vi.fn(() => {
        return removeListener;
      }),
    });
    _installProvider(DesktopAuthProvider);

    let settled = false;
    const pending = AuthClient.readSessionForAuth().finally(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(settled).toBe(false);
    expect(removeListener).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(101_000);
    await expect(pending).resolves.toEqual({ kind: "unavailable" });
    expect(removeListener).toHaveBeenCalledOnce();
    expect(webAuthMocks.db).not.toHaveBeenCalled();
  });

  it("allows 20-second delayed IPC replies on signIn, getSession, and refreshIfNeeded", async () => {
    vi.useFakeTimers();
    const removeListener = vi.fn();
    const pendingReplies = new Map<string, (reply: unknown) => void>();
    __setIpcBridgeForTests({
      send: (channel, message) => {
        const { id } = message as { id: string };
        setTimeout(() => {
          const result =
            channel === "auth.signIn"
              ? {
                  userId: "user-9",
                  email: "slow@avandarlabs.com",
                  accessToken: "tok-slow",
                  accessTokenExpiresAt: Date.now() + 600_000,
                }
              : channel === "auth.getSession"
                ? { session: _makeSession({ email: "slow@avandarlabs.com" }) }
                : {};
          pendingReplies.get(`${channel}.reply:${id}`)?.({
            id,
            ok: true,
            result,
          });
        }, 20_000);
      },
      once: (channel, cb, requestId) => {
        const key = `${channel}:${requestId ?? ""}`;
        pendingReplies.set(key, cb);
        return () => {
          pendingReplies.delete(key);
          removeListener();
        };
      },
    });

    const published: Array<PlatformSession | undefined> = [];
    const unsubscribe = DesktopAuthProvider.onAuthChange((sess) => {
      published.push(sess);
    });
    const signInPromise = DesktopAuthProvider.signIn({
      kind: "password",
      email: "slow@avandarlabs.com",
      password: "secret",
    });
    await vi.advanceTimersByTimeAsync(20_000);
    const signedIn = await signInPromise;
    unsubscribe();

    expect(signedIn.userId).toBe("user-9");
    expect(published.at(-1)?.userId).toBe("user-9");

    const sessionPromise = DesktopAuthProvider.getSession();
    const refreshPromise = DesktopAuthProvider.refreshIfNeeded();
    await vi.advanceTimersByTimeAsync(20_000);
    await expect(sessionPromise).resolves.toMatchObject({
      email: "slow@avandarlabs.com",
    });
    await expect(refreshPromise).resolves.toBeUndefined();
    expect(removeListener).toHaveBeenCalledTimes(3);
  });

  it("aborts lost signOut IPC reply after 15 seconds and cleans up listener", async () => {
    vi.useFakeTimers();
    const removeListener = vi.fn();
    __setIpcBridgeForTests({
      send: vi.fn(),
      once: vi.fn(() => {
        return removeListener;
      }),
    });

    const signOutPromise = DesktopAuthProvider.signOut();
    const rejection = expect(signOutPromise).rejects.toThrow(/abort/i);
    await vi.advanceTimersByTimeAsync(15_000);
    await rejection;
    expect(removeListener).toHaveBeenCalledOnce();
  });
});
