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

function _createFakeProvider(
  session: PlatformSession | undefined,
): AuthProvider & {
  getListenerCount: () => number;
  unsubscribeSpy: ReturnType<typeof vi.fn>;
} {
  const listeners = new Set<
    (nextSession: PlatformSession | undefined) => void
  >();
  const unsubscribeSpy = vi.fn();
  let current = session;
  return {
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
      current = _makeSession({ email: credentials.email });
      listeners.forEach((cb) => {
        cb(current);
      });
      return current;
    }),
    signOut: vi.fn(async () => {
      current = undefined;
      listeners.forEach((cb) => {
        cb(undefined);
      });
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

  it("signOut clears the keychain and emits SIGNED_OUT", async () => {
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

    const pending = AuthClient.readSessionForAuth();
    await vi.advanceTimersByTimeAsync(35_000);

    await expect(pending).resolves.toEqual({ kind: "unavailable" });
    expect(removeListener).toHaveBeenCalledOnce();
    expect(webAuthMocks.db).not.toHaveBeenCalled();
  });
});
