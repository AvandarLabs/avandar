/**
 * Web-mode `INITIAL_SESSION` and `SIGNED_OUT` race tests for `useAuth`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { useAuth } from "@/hooks/auth/useAuth";
import { act, renderHook } from "@/test-utils";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import type { AnyRouter } from "@tanstack/react-router";

const USER_A = "11111111-1111-4111-8111-111111111111";

type WebAuthCallback = (
  event: AuthChangeEvent,
  session: Session | null,
) => void;

type GetSessionResult = {
  data: { session: Session | null };
  error: Error | null;
};

const webAuthMock = vi.hoisted(() => {
  const listeners = new Set<WebAuthCallback>();
  let getSessionImpl: () => Promise<GetSessionResult> = async () => {
    return { data: { session: null }, error: null };
  };
  return {
    listeners,
    setGetSession: (impl: () => Promise<GetSessionResult>): void => {
      getSessionImpl = impl;
    },
    emit: (event: AuthChangeEvent, session: Session | null): void => {
      Array.from(listeners).forEach((cb) => {
        cb(event, session);
      });
    },
    getSession: (): Promise<GetSessionResult> => {
      return getSessionImpl();
    },
    onAuthStateChange: (cb: WebAuthCallback) => {
      listeners.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              listeners.delete(cb);
            },
          },
        },
      };
    },
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          auth: {
            getSession: () => {
              return webAuthMock.getSession();
            },
            onAuthStateChange: (cb: WebAuthCallback) => {
              return webAuthMock.onAuthStateChange(cb);
            },
            signOut: vi.fn(),
          },
        };
      },
    },
  };
});

function _makeSupabaseSession(userId: string): Session {
  const user = createPartialDoubleForTest<User>({
    id: userId,
    email: `${userId}@example.com`,
  });
  return createPartialDoubleForTest<Session>({
    access_token: `tok-${userId}`,
    expires_at: Math.floor((Date.now() + 600_000) / 1000),
    user,
  });
}

function _createRouter(): AnyRouter {
  return createPartialDoubleForTest<AnyRouter>({
    invalidate: vi.fn(),
    navigate: vi.fn(),
    state: { location: { search: "" } },
  });
}

function _configureWebJobSession(userId: string): void {
  JobSession.__configureForTests({
    waitForPlatform: async () => {
      return "web";
    },
    readWebSession: async () => {
      return {
        kind: "session",
        userId,
        expiresAt: Date.now() + 600_000,
      };
    },
  });
}

describe("useAuth web INITIAL_SESSION handling", () => {
  beforeEach(() => {
    webAuthMock.listeners.clear();
    AuthClient.resetManualSignOut();
    JobSession.__resetForTests();
    PlatformRegistry.resetForTests();
    vi.stubGlobal("navigator", { onLine: true });
    delete document.documentElement.dataset.avaPlatform;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    webAuthMock.listeners.clear();
    delete document.documentElement.dataset.avaPlatform;
    PlatformRegistry.resetForTests();
    JobSession.__resetForTests();
    AuthClient.resetManualSignOut();
  });

  it("keeps bootstrap pending when null INITIAL_SESSION precedes unavailable lookup", async () => {
    vi.useFakeTimers();
    let resolveInitial!: (value: GetSessionResult) => void;
    let calls = 0;
    webAuthMock.setGetSession(() => {
      calls += 1;
      if (calls === 1) {
        return new Promise<GetSessionResult>((res) => {
          resolveInitial = res;
        });
      }
      return Promise.resolve({
        data: { session: _makeSupabaseSession(USER_A) },
        error: null,
      });
    });
    _configureWebJobSession(USER_A);

    const router = _createRouter();
    const { result } = renderHook(() => {
      return useAuth(router);
    });

    await act(async () => {
      webAuthMock.emit("INITIAL_SESSION", null);
      await Promise.resolve();
    });
    await act(async () => {
      resolveInitial({
        data: { session: null },
        error: new Error("storage offline"),
      });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(result.current.user?.id).toBe(USER_A);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("keeps bootstrap pending when unavailable lookup precedes null INITIAL_SESSION", async () => {
    vi.useFakeTimers();
    let calls = 0;
    webAuthMock.setGetSession(async () => {
      calls += 1;
      if (calls === 1) {
        return {
          data: { session: null },
          error: new Error("storage offline"),
        };
      }
      return {
        data: { session: _makeSupabaseSession(USER_A) },
        error: null,
      };
    });
    _configureWebJobSession(USER_A);

    const router = _createRouter();
    const { result } = renderHook(() => {
      return useAuth(router);
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => {
      webAuthMock.emit("INITIAL_SESSION", null);
      await Promise.resolve();
    });
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(result.current.user?.id).toBe(USER_A);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("commits signedOut when web lookup confirms an empty session", async () => {
    webAuthMock.setGetSession(async () => {
      return { data: { session: null }, error: null };
    });
    _configureWebJobSession(USER_A);

    const router = _createRouter();
    const { result } = renderHook(() => {
      return useAuth(router);
    });

    await act(async () => {
      webAuthMock.emit("INITIAL_SESSION", null);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");
    expect(result.current.user).toBeUndefined();
  });

  it("fences a stale initial lookup after real SIGNED_OUT", async () => {
    let resolveInitial!: (value: GetSessionResult) => void;
    webAuthMock.setGetSession(() => {
      return new Promise<GetSessionResult>((res) => {
        resolveInitial = res;
      });
    });
    _configureWebJobSession(USER_A);

    const router = _createRouter();
    const { result } = renderHook(() => {
      return useAuth(router);
    });

    await act(async () => {
      webAuthMock.emit("SIGNED_OUT", null);
      await Promise.resolve();
    });
    await act(async () => {
      resolveInitial({
        data: { session: _makeSupabaseSession(USER_A) },
        error: null,
      });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.user).toBeUndefined();
    expect(JobSession.getSnapshot().state).toBe("signedOut");
  });
});
