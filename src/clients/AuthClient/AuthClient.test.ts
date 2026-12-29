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
    getSession: vi.fn(async () => {
      return { data: { session: null }, error: null };
    }),
    signInWithPassword: vi.fn(async () => {
      throw new Error("AvaSupabase should not be called on desktop");
    }),
    signOut: vi.fn(async () => {
      return { error: null };
    }),
    onAuthStateChange: vi.fn(() => {
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }),
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        webAuthMocks.db();
        return {
          auth: {
            getSession: webAuthMocks.getSession,
            signInWithPassword: webAuthMocks.signInWithPassword,
            signOut: webAuthMocks.signOut,
            onAuthStateChange: webAuthMocks.onAuthStateChange,
            resetPasswordForEmail: vi.fn(),
            updateUser: vi.fn(),
            signUp: vi.fn(),
          },
        };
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

function _makeSignedInSession(email: string): PlatformSession {
  return {
    userId: "user-1",
    email,
    accessToken: "access-1",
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
  const listeners = new Set<
    (authSession: PlatformSession | undefined) => void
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
      current = _makeSignedInSession(credentials.email);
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
    const platformSession: PlatformSession = {
      userId: "user-42",
      email: "pablo@avandarlabs.com",
      accessToken: "tok-abc",
      accessTokenExpiresAt: Date.now() + 60_000,
      mode: "online",
    };
    _installPlatformImpls(_createFakeAuthProvider(platformSession));
    const session = await AuthClient.getCurrentSession();
    expect(session).toBeDefined();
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
    const provider = _createFakeAuthProvider({
      userId: "u",
      email: "e",
      accessToken: "t",
      accessTokenExpiresAt: Date.now() + 60_000,
      mode: "online",
    });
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
    const provider = _createFakeAuthProvider({
      userId: "user-a",
      email: "a@example.com",
      accessToken: "tok",
      accessTokenExpiresAt: Date.now() + 60_000,
      mode: "online",
    });
    vi.mocked(provider.getSession).mockImplementation(async () => {
      return mainHasSession
        ? {
            userId: "user-a",
            email: "a@example.com",
            accessToken: "tok",
            accessTokenExpiresAt: Date.now() + 60_000,
            mode: "online",
          }
        : undefined;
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
    sub.unsubscribe();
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
