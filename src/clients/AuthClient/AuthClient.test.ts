// @vitest-environment happy-dom
/**
 * Unit tests for `AuthClient`, verifying desktop auth routing (including
 * loading Electrobun hosts before the marker), subscription unlinking,
 * missing-provider safety, failed sign-out re-probing, and lost IPC aborting.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { AuthClient } from "./AuthClient";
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

function _makeSignedInSession(options: {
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

function _createFakeAuthProvider(
  session: PlatformSession | undefined,
): AuthProvider & {
  getListenerCount: () => number;
  unsubscribeSpy: ReturnType<typeof vi.fn>;
} {
  const listeners = new Set<(next: PlatformSession | undefined) => void>();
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
      current = _makeSignedInSession({ email: credentials.email });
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

function _installPlatformImpls(authProvider: AuthProvider): void {
  PlatformRegistry.setImpls({
    authProvider,
    duckDb: {} as PlatformImpls["duckDb"],
    datasetBlobStore: {} as PlatformImpls["datasetBlobStore"],
  });
}

describe("AuthClient (desktop polyfill)", () => {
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
    _installPlatformImpls(_createFakeAuthProvider(undefined));
    const session = await AuthClient.getCurrentSession();
    expect(session).toBeUndefined();
  });

  it("getCurrentSession returns a Supabase-shaped session when keychain has one", async () => {
    const platformSession = _makeSignedInSession({
      email: "pablo@avandarlabs.com",
      userId: "user-42",
      accessToken: "tok-abc",
    });
    _installPlatformImpls(_createFakeAuthProvider(platformSession));
    const session = await AuthClient.getCurrentSession();
    expect(session?.access_token).toBe("tok-abc");
    expect(session?.user.id).toBe("user-42");
    expect(session?.user.email).toBe("pablo@avandarlabs.com");
  });

  it("signIn routes through the keychain-backed AuthProvider", async () => {
    const provider = _createFakeAuthProvider(undefined);
    _installPlatformImpls(provider);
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
    const provider = _createFakeAuthProvider(
      _makeSignedInSession({ email: "e", userId: "u" }),
    );
    _installPlatformImpls(provider);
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
    const provider = _createFakeAuthProvider(undefined);
    _installPlatformImpls(provider);

    const sub = AuthClient.onAuthStateChange(() => {});
    const read = await AuthClient.readSessionForAuth();
    sub.unsubscribe();

    expect(read).toEqual({ kind: "known", session: undefined });
    expect(webAuthMocks.db).not.toHaveBeenCalled();
    expect(provider.unsubscribeSpy).toHaveBeenCalledOnce();
  });

  it("unlinks the desktop provider subscription only when the last listener leaves", () => {
    const provider = _createFakeAuthProvider(undefined);
    _installPlatformImpls(provider);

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

  it("re-probes and emits SIGNED_OUT when signOut fails after main already cleared credentials", async () => {
    let mainHasSession = true;
    const session = _makeSignedInSession({
      email: "a@example.com",
      userId: "user-a",
      accessToken: "tok",
    });
    const provider = _createFakeAuthProvider(session);
    vi.mocked(provider.getSession).mockImplementation(async () => {
      return mainHasSession ? session : undefined;
    });
    vi.mocked(provider.signOut).mockImplementationOnce(async () => {
      mainHasSession = false;
      throw new Error("post-clear hook failed");
    });
    _installPlatformImpls(provider);

    const events: string[] = [];
    const sub = AuthClient.onAuthStateChange((event) => {
      events.push(event);
    });

    await expect(AuthClient.signOut()).rejects.toThrow(/post-clear hook/);
    await vi.waitFor(() => {
      expect(events).toContain("SIGNED_OUT");
      expect(JobSession.getSnapshot().state).toBe("signedOut");
    });
    expect(AuthClient.isManuallySignedOut()).toBe(true);
    sub.unsubscribe();
  });

  it("unwedges recovery after failed signOut with unavailable reprobe", async () => {
    vi.useFakeTimers();
    let getSessionCalls = 0;
    const activeSession = _makeSignedInSession({
      email: "a@example.com",
      userId: "11111111-1111-4111-8111-111111111111",
      accessToken: "tok",
    });
    const provider = _createFakeAuthProvider(activeSession);
    vi.mocked(provider.signOut).mockRejectedValueOnce(new Error("ipc error"));
    vi.mocked(provider.getSession).mockImplementation(async () => {
      getSessionCalls += 1;
      if (getSessionCalls === 1) {
        throw new Error("bridge offline");
      }
      return activeSession;
    });
    _installPlatformImpls(provider);
    JobSession.__configureForTests({
      waitForPlatform: async () => {
        return "desktop";
      },
      callDesktopSession: async () => {
        return {
          kind: "session",
          owner: { userId: activeSession.userId, generation: 2 },
          mode: "online",
          expiresAt: Date.now() + 600_000,
        };
      },
    });
    const detach = JobSession.attachRoot({
      onBootstrapRetry: async () => {
        const res = await AuthClient.readSessionForAuth();
        if (res.kind === "known") {
          JobSession.observe("INITIAL_SESSION", res.session?.user.id);
        }
      },
    });

    await expect(AuthClient.signOut()).rejects.toThrow(/ipc error/);
    await Promise.resolve();
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(JobSession.getSnapshot().scope?.userId).toBe(activeSession.userId);
    detach();
  });

  it("clears manual sign-out flag when failed signOut reprobe confirms a live session", async () => {
    const provider = _createFakeAuthProvider(
      _makeSignedInSession({
        email: "a@example.com",
        userId: "user-a",
        accessToken: "tok",
      }),
    );
    vi.mocked(provider.signOut).mockRejectedValueOnce(new Error("still live"));
    _installPlatformImpls(provider);

    await expect(AuthClient.signOut()).rejects.toThrow(/still live/);
    await vi.waitFor(() => {
      expect(AuthClient.isManuallySignedOut()).toBe(false);
    });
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
    _installPlatformImpls(DesktopAuthProvider);

    const pending = AuthClient.readSessionForAuth();
    await vi.advanceTimersByTimeAsync(35_000);

    await expect(pending).resolves.toEqual({ kind: "unavailable" });
    expect(removeListener).toHaveBeenCalledOnce();
    expect(webAuthMocks.db).not.toHaveBeenCalled();
  });
});
