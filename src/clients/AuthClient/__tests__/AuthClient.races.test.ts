// @vitest-environment happy-dom
/**
 * Concurrency and transition-fencing tests for `AuthClient` and
 * `DesktopAuthProvider`: failed sign-out reprobes, superseded desktop ops
 * before bridge readiness, and gated web `onAuthStateChange` during races.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { AuthClient } from "../AuthClient";
import type { ReplyEnvelope, RequestEnvelope } from "$/platform/ipc/envelopes";
import type {
  AuthProvider,
  Session as PlatformSession,
} from "$/platform/types/AuthProvider.types";
import type { PlatformImpls } from "@/config/platform/PlatformProvider/PlatformProvider";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";

const platformState = vi.hoisted(() => {
  return { isDesktop: true };
});

type WebAuthCallback = (event: AuthChangeEvent, session: Session | null) => void;

const webAuthMocks = vi.hoisted(() => {
  const callbacks = new Set<WebAuthCallback>();
  return {
    callbacks,
    emit: (event: AuthChangeEvent, session: Session | null) => {
      callbacks.forEach((cb) => {
        cb(event, session);
      });
    },
    getSession: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: vi.fn((cb: WebAuthCallback) => {
      callbacks.add(cb);
      return {
        data: {
          subscription: {
            id: "web-sub",
            callback: cb,
            unsubscribe: () => {
              callbacks.delete(cb);
            },
          },
        },
      };
    }),
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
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

function _makePlatformSession(options: {
  email: string;
  userId: string;
}): PlatformSession {
  return {
    userId: options.userId,
    email: options.email,
    accessToken: `tok-${options.userId}`,
    accessTokenExpiresAt: Date.now() + 600_000,
    mode: "online",
  };
}

function _makeWebSession(userId: string): { user: User; session: Session } {
  const user = createPartialDoubleForTest<User>({
    id: userId,
    email: `${userId}@example.com`,
  });
  const session = createPartialDoubleForTest<Session>({
    access_token: `tok-${userId}`,
    expires_at: Math.floor((Date.now() + 600_000) / 1000),
    user,
  });
  return { user, session };
}

function _installFailingSignOutProvider(options: {
  getSession: () => Promise<PlatformSession | undefined>;
  signOut: () => Promise<void>;
}): void {
  PlatformRegistry.setImpls(
    createPartialDoubleForTest<PlatformImpls>({
      authProvider: createPartialDoubleForTest<AuthProvider>({
        getSession: options.getSession,
        signOut: options.signOut,
        onAuthChange: () => {
          return () => {};
        },
      }),
    }),
  );
}

describe("AuthClient transition races", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    webAuthMocks.callbacks.clear();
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
    AuthClient.resetManualSignOut();
  });

  it("re-probes and emits SIGNED_OUT when signOut fails after main cleared credentials", async () => {
    let mainHasSession = true;
    const session = _makePlatformSession({
      email: "a@example.com",
      userId: "user-a",
    });
    _installFailingSignOutProvider({
      getSession: vi.fn(async () => {
        return mainHasSession ? session : undefined;
      }),
      signOut: vi.fn(async () => {
        mainHasSession = false;
        throw new Error("post-clear hook failed");
      }),
    });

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
    let calls = 0;
    const active = _makePlatformSession({
      email: "a@example.com",
      userId: "11111111-1111-4111-8111-111111111111",
    });
    _installFailingSignOutProvider({
      getSession: vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          throw new Error("bridge offline");
        }
        return active;
      }),
      signOut: vi.fn(async () => {
        throw new Error("ipc error");
      }),
    });
    JobSession.__configureForTests({
      waitForPlatform: async () => {
        return "desktop";
      },
      callDesktopSession: async () => {
        return {
          kind: "session",
          owner: { userId: active.userId, generation: 2 },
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
    expect(JobSession.getSnapshot().scope?.userId).toBe(active.userId);
    detach();
  });

  it("clears manual sign-out flag when failed signOut reprobe confirms a live session", async () => {
    const active = _makePlatformSession({
      email: "a@example.com",
      userId: "user-a",
    });
    _installFailingSignOutProvider({
      getSession: vi.fn(async () => {
        return active;
      }),
      signOut: vi.fn(async () => {
        throw new Error("still live");
      }),
    });

    await expect(AuthClient.signOut()).rejects.toThrow(/still live/);
    await vi.waitFor(() => {
      expect(AuthClient.isManuallySignedOut()).toBe(false);
    });
  });

  it("aborts superseded DesktopAuthProvider signIn before bridge arrives so it never sends IPC", async () => {
    vi.useFakeTimers();
    platformState.isDesktop = false;
    vi.stubGlobal("__electrobunWebviewId", 1);
    const sentPayloads: Array<{ channel: string; payload: unknown }> = [];
    const replyListeners = new Map<string, (msg: unknown) => void>();
    const bridge = {
      once: (channel: string, cb: (msg: unknown) => void, reqId?: string) => {
        const key = `${channel}:${reqId ?? ""}`;
        replyListeners.set(key, cb);
        return () => {
          replyListeners.delete(key);
        };
      },
      send: (channel: string, message: unknown) => {
        const envelope = message as RequestEnvelope;
        sentPayloads.push({ channel, payload: envelope.payload });
        queueMicrotask(() => {
          replyListeners.get(`${channel}.reply:${envelope.id}`)?.({
            id: envelope.id,
            ok: true,
            result: {
              userId: "user-b",
              email: "b@example.com",
              accessToken: "tok-b",
              accessTokenExpiresAt: Date.now() + 600_000,
            },
          } satisfies ReplyEnvelope);
        });
      },
    };

    const first = DesktopAuthProvider.signIn({
      kind: "password",
      email: "a@example.com",
      password: "a",
    });
    const second = DesktopAuthProvider.signIn({
      kind: "password",
      email: "b@example.com",
      password: "b",
    });
    await expect(first).rejects.toThrow(/aborted|superseded/i);
    platformState.isDesktop = true;
    __setIpcBridgeForTests(bridge);
    await vi.advanceTimersByTimeAsync(100);
    await expect(second).resolves.toMatchObject({ userId: "user-b" });
    expect(sentPayloads).toEqual([
      { channel: "auth.signIn", payload: { email: "b@example.com", password: "b" } },
    ]);
  });

  it("suppresses superseded web signIn onAuthStateChange so user A never publishes", async () => {
    platformState.isDesktop = false;
    const dataA = _makeWebSession("user-a");
    const dataB = _makeWebSession("user-b");
    let resolveA!: (val: { data: typeof dataA; error: null }) => void;
    let resolveB!: (val: { data: typeof dataB; error: null }) => void;
    webAuthMocks.signInWithPassword
      .mockReturnValueOnce(
        new Promise((res) => {
          resolveA = res;
        }),
      )
      .mockReturnValueOnce(
        new Promise((res) => {
          resolveB = res;
        }),
      );
    JobSession.__configureForTests({
      isDesktopHost: () => {
        return false;
      },
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: async () => {
        return {
          kind: "session",
          userId: "user-b",
          expiresAt: Date.now() + 600_000,
        };
      },
    });
    const publishedUsers: Array<string | undefined> = [];
    const sub = AuthClient.onAuthStateChange((event, session) => {
      JobSession.observe(event, session?.user.id);
      publishedUsers.push(session?.user.id);
    });
    const attemptA = AuthClient.signIn({ email: "a@example.com", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@example.com", password: "b" });
    // Supabase emits SIGNED_IN for superseded A while B is still in flight.
    webAuthMocks.emit("SIGNED_IN", dataA.session);
    resolveA({ data: dataA, error: null });
    await expect(attemptA).rejects.toThrow(/superseded/i);
    expect(publishedUsers).toEqual([]);
    expect(JobSession.getSnapshot().scope).toBeUndefined();

    webAuthMocks.emit("SIGNED_IN", dataB.session);
    resolveB({ data: dataB, error: null });
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });
    await JobSession.recheck();
    expect(publishedUsers).toEqual(["user-b"]);
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "web", userId: "user-b" },
    });
    sub.unsubscribe();
  });
});
