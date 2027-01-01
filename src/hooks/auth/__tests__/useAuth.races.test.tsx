/**
 * Auth race, transition fencing, offline sign-out, redirect, and StrictMode
 * integration tests for `useAuth`.
 */
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { useAuth } from "@/hooks/auth/useAuth";
import { act, render, renderHook } from "@/test-utils";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { Session as PlatformSession } from "$/platform/types/AuthProvider.types";
import type { PlatformImpls } from "@/config/platform/PlatformProvider/PlatformProvider";
import type { AnyRouter } from "@tanstack/react-router";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          auth: {
            getSession: vi.fn(),
            onAuthStateChange: vi.fn(),
            signOut: vi.fn(),
          },
        };
      },
    },
  };
});

function _makeSession(userId: string): PlatformSession {
  return {
    userId,
    email: `${userId}@example.com`,
    accessToken: `tok-${userId}`,
    accessTokenExpiresAt: Date.now() + 600_000,
    mode: "online",
  };
}

function _makeDesktopSnap(options: {
  userId: string;
  generation: number;
}): DesktopSession {
  return {
    kind: "session",
    owner: options,
    mode: "online",
    expiresAt: Date.now() + 600_000,
  };
}

function _createRouter(search = ""): {
  router: AnyRouter;
  navigate: ReturnType<typeof vi.fn>;
} {
  const navigate = vi.fn();
  return {
    router: createPartialDoubleForTest<AnyRouter>({
      invalidate: vi.fn(),
      navigate,
      state: { location: { search } },
    }),
    navigate,
  };
}

function _installProvider(options: {
  getSession: () => Promise<PlatformSession | undefined>;
  signOut?: () => Promise<void>;
}): {
  emit: (session: PlatformSession | undefined) => void;
  activeListeners: () => number;
} {
  const listeners = new Set<(session: PlatformSession | undefined) => void>();
  PlatformRegistry.setImpls(
    createPartialDoubleForTest<PlatformImpls>({
      authProvider: {
        getSession: options.getSession,
        signIn: vi.fn(),
        signOut: options.signOut ?? vi.fn(async () => {}),
        refreshIfNeeded: vi.fn(),
        onAuthChange: (cb: (session: PlatformSession | undefined) => void) => {
          listeners.add(cb);
          return () => {
            listeners.delete(cb);
          };
        },
      },
    }),
  );
  return {
    emit: (session) => {
      listeners.forEach((cb) => {
        cb(session);
      });
    },
    activeListeners: () => {
      return listeners.size;
    },
  };
}

function _configureDesktopJobSession(options: {
  userId: string;
  generation: number;
}): void {
  JobSession.__configureForTests({
    waitForPlatform: async () => {
      return "desktop";
    },
    callDesktopSession: async () => {
      return _makeDesktopSnap(options);
    },
  });
}

type Props = {
  router: AnyRouter;
};

function AuthProbe({ router }: Props): JSX.Element {
  const { user } = useAuth(router);
  return <div data-testid="auth-user">{user?.id ?? "none"}</div>;
}

describe("useAuth races and lifecycle", () => {
  beforeEach(() => {
    AuthClient.resetManualSignOut();
    JobSession.__resetForTests();
    vi.stubGlobal("navigator", { onLine: true });
    document.documentElement.dataset.avaPlatform = "desktop";
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.avaPlatform;
    PlatformRegistry.resetForTests();
    JobSession.__resetForTests();
    AuthClient.resetManualSignOut();
  });

  it("prevents a late initial lookup from replacing user B", async () => {
    let resolveInitial!: (value: PlatformSession | undefined) => void;
    const initialLookup = new Promise<PlatformSession | undefined>((res) => {
      resolveInitial = res;
    });
    const controllable = _installProvider({
      getSession: () => {
        return initialLookup;
      },
    });
    _configureDesktopJobSession({ userId: USER_B, generation: 2 });
    const { router } = _createRouter();
    const { result } = renderHook(() => {
      return useAuth(router);
    });
    await act(async () => {
      controllable.emit(_makeSession(USER_B));
      await Promise.resolve();
    });
    await JobSession.recheck();

    const scopeA = {
      platform: "desktop" as const,
      userId: USER_A,
      generation: 1,
      mainGeneration: 1,
    };
    await act(async () => {
      resolveInitial(_makeSession(USER_A));
      await Promise.resolve();
    });
    expect(result.current.user?.id).toBe(USER_B);
    expect(JobSession.isCurrent(scopeA, 1)).toBe(false);
    expect(JobSession.getSnapshot().scope?.userId).toBe(USER_B);
  });

  it("drops a slow initial lookup settling during an active transition", async () => {
    let resolveInitial!: (value: PlatformSession | undefined) => void;
    const initialLookup = new Promise<PlatformSession | undefined>((res) => {
      resolveInitial = res;
    });
    let calls = 0;
    _installProvider({
      getSession: () => {
        calls += 1;
        if (calls === 1) {
          return initialLookup;
        }
        return Promise.resolve(_makeSession(USER_B));
      },
    });
    _configureDesktopJobSession({ userId: USER_B, generation: 2 });
    const { router } = _createRouter();
    const { result } = renderHook(() => {
      return useAuth(router);
    });

    JobSession.beginTransition();
    await act(async () => {
      resolveInitial(_makeSession(USER_A));
      await Promise.resolve();
    });
    expect(result.current.user).toBeUndefined();
    expect(JobSession.getSnapshot().state).toBe("checking");

    // Retry after failed transition must not reuse stale initial lookup.
    JobSession.markRootBootstrapPending({ fromFailedTransition: true });
    await act(async () => {
      await JobSession.recheck();
    });
    expect(result.current.user?.id).toBe(USER_B);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("resets manual sign-out flag when bootstrap recovery confirms a live session", async () => {
    vi.useFakeTimers();
    let probeCalls = 0;
    _installProvider({
      getSession: async () => {
        probeCalls += 1;
        if (probeCalls === 2) {
          throw new Error("bridge temporarily unavailable");
        }
        return _makeSession(USER_A);
      },
      signOut: async () => {
        throw new Error("ipc failed");
      },
    });
    _configureDesktopJobSession({ userId: USER_A, generation: 1 });
    const { router } = _createRouter();
    renderHook(() => {
      return useAuth(router);
    });
    await act(async () => {
      await Promise.resolve();
      await JobSession.recheck();
    });

    await act(async () => {
      await expect(AuthClient.signOut()).rejects.toThrow(/ipc failed/);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(AuthClient.isManuallySignedOut()).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(AuthClient.isManuallySignedOut()).toBe(false);
  });

  it("notifies JobSession of offline sign-out before suppression", async () => {
    const controllable = _installProvider({
      getSession: async () => {
        return _makeSession(USER_A);
      },
    });
    _configureDesktopJobSession({ userId: USER_A, generation: 1 });
    const { router } = _createRouter();
    const { result } = renderHook(() => {
      return useAuth(router);
    });
    await act(async () => {
      await Promise.resolve();
      await JobSession.recheck();
    });
    const before = JobSession.getSnapshot();
    expect(before.state).toBe("ready");

    vi.stubGlobal("navigator", { onLine: false });
    await act(async () => {
      controllable.emit(undefined);
    });
    expect(result.current.user?.id).toBe(USER_A);
    expect(JobSession.getSnapshot().state).toBe("signedOut");
    expect(JobSession.isCurrent(before.scope!, before.revision)).toBe(false);
  });

  it("navigates to the redirect target after sign-in with one StrictMode subscription", async () => {
    const controllable = _installProvider({
      getSession: async () => {
        return undefined;
      },
    });
    const { router, navigate } = _createRouter("?redirect=/workspaces");
    const { unmount } = render(
      <StrictMode>
        <AuthProbe router={router} />
      </StrictMode>,
    );
    expect(controllable.activeListeners()).toBe(1);
    await act(async () => {
      controllable.emit(_makeSession(USER_A));
      await Promise.resolve();
    });
    expect(navigate).toHaveBeenCalledWith({ to: "/workspaces" });
    unmount();
    expect(controllable.activeListeners()).toBe(0);
  });
});
