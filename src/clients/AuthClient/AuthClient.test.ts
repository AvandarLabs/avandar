import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { AuthClient } from "./AuthClient";
import type {
  AuthChangeReason,
  AuthCredentials,
  AuthProvider,
  Session as PlatformSession,
} from "$/platform/types/AuthProvider.types";
import type { PlatformImpls } from "@/config/platform/PlatformProvider/PlatformProvider";

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: vi.fn(() => {
        return {
          auth: {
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
            resetPasswordForEmail: vi.fn(),
            updateUser: vi.fn(),
            signUp: vi.fn(),
          },
        };
      }),
    },
  };
});

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return true;
    },
  };
});

type FakeAuthListener = (
  authSession: PlatformSession | undefined,
  reason?: AuthChangeReason,
) => void;

type FakeAuthProvider = AuthProvider & {
  emitAuthChange: (
    options: Readonly<{
      session: PlatformSession | undefined;
      reason?: AuthChangeReason;
    }>,
  ) => void;
  getListenerCount: () => number;
};

function _makeFakeSignInSession(
  credentials: AuthCredentials,
): PlatformSession {
  if (credentials.kind !== "password") {
    throw new Error("only password sign-in supported in test");
  }
  return {
    userId: "user-1",
    email: credentials.email,
    accessToken: "access-1",
    accessTokenExpiresAt: Date.now() + 3600_000,
    mode: "online",
  };
}

function _createFakeAuthProvider(
  session: PlatformSession | undefined,
): FakeAuthProvider {
  const listeners = new Set<FakeAuthListener>();
  let current = session;
  const emit = (
    options: Readonly<{
      session: PlatformSession | undefined;
      reason?: AuthChangeReason;
    }>,
  ): void => {
    current = options.session;
    listeners.forEach((cb) => {
      cb(options.session, options.reason);
    });
  };
  return {
    getSession: vi.fn(async () => {
      return current;
    }),
    signIn: vi.fn(async (credentials) => {
      const authSession = _makeFakeSignInSession(credentials);
      emit({ session: authSession, reason: "signed-in" });
      return authSession;
    }),
    signOut: vi.fn(async () => {
      emit({ session: undefined, reason: "signed-out" });
    }),
    refreshIfNeeded: vi.fn(async () => {}),
    onAuthChange: (callback) => {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    emitAuthChange: emit,
    getListenerCount: () => {
      return listeners.size;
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
    AuthClient.resetManualSignOut();
  });

  afterEach(() => {
    PlatformRegistry.resetForTests();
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
    try {
      await AuthClient.signOut();
    } finally {
      sub.unsubscribe();
    }
    expect(provider.signOut).toHaveBeenCalled();
    expect(events.at(-1)).toEqual({ event: "SIGNED_OUT", signed: false });
  });

  it("emits TOKEN_REFRESHED when desktop authProvider signals token-refreshed", () => {
    const platformSession: PlatformSession = {
      userId: "user-42",
      email: "pablo@avandarlabs.com",
      accessToken: "refreshed-tok",
      accessTokenExpiresAt: Date.now() + 60_000,
      mode: "online",
    };
    const provider = _createFakeAuthProvider(platformSession);
    _installPlatformImpls(provider);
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
    const session: PlatformSession = {
      userId: "user-42",
      email: "pablo@avandarlabs.com",
      accessToken: "tok",
      accessTokenExpiresAt: Date.now() + 60_000,
      mode: "online",
    };
    const firstProvider = _createFakeAuthProvider(session);
    _installPlatformImpls(firstProvider);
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

    const flakyBase = _createFakeAuthProvider(session);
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
    _installPlatformImpls(flakyProvider);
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
});
