/**
 * Integration tests for `useAuth` mounted inside `PlatformProvider`, covering
 * delayed desktop signals, late initial lookup races, recovery retries,
 * offline sign-out ordering, redirects, StrictMode remount, and missing
 * provider safety.
 */
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PlatformProvider } from "@/config/platform/PlatformProvider/PlatformProvider";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { useAuth } from "@/hooks/auth/useAuth";
import { act, render, renderHook, screen } from "@/test-utils";
import type { IpcBridge } from "$/platform/ipc/client";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { ReplyEnvelope, RequestEnvelope } from "$/platform/ipc/envelopes";
import type { Session as PlatformSession } from "$/platform/types/AuthProvider.types";
import type { PlatformImpls } from "@/config/platform/PlatformProvider/PlatformProvider";
import type { AnyRouter } from "@tanstack/react-router";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const webAuthCalls = vi.hoisted(() => {
  return [] as string[];
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        webAuthCalls.push("db");
        return {
          auth: { getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() },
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

function _createDesktopBridge(options: {
  getAuthSession: () => PlatformSession | null;
  getJobSession: () => DesktopSession;
}): { bridge: IpcBridge; sentChannels: string[] } {
  const sentChannels: string[] = [];
  const listeners = new Map<string, (msg: unknown) => void>();
  const bridge: IpcBridge = {
    once: (channel, cb, requestId) => {
      const key = `${channel}:${requestId ?? ""}`;
      listeners.set(key, cb);
      return () => {
        listeners.delete(key);
      };
    },
    send: (channel, message) => {
      sentChannels.push(channel);
      const { id } = message as RequestEnvelope;
      const result =
        channel === "auth.getSession"
          ? { session: options.getAuthSession() }
          : options.getJobSession();
      queueMicrotask(() => {
        listeners.get(`${channel}.reply:${id}`)?.({
          id,
          ok: true,
          result,
        } satisfies ReplyEnvelope);
      });
    },
  };
  return { bridge, sentChannels };
}

function _installProvider(
  getSession: () => Promise<PlatformSession | undefined>,
): {
  emit: (session: PlatformSession | undefined) => void;
  activeListeners: () => number;
} {
  const listeners = new Set<(session: PlatformSession | undefined) => void>();
  PlatformRegistry.setImpls(
    createPartialDoubleForTest<PlatformImpls>({
      authProvider: {
        getSession,
        signIn: vi.fn(),
        signOut: vi.fn(),
        refreshIfNeeded: vi.fn(),
        onAuthChange: (cb) => {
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

describe("useAuth", () => {
  beforeEach(() => {
    webAuthCalls.length = 0;
    JobSession.__resetForTests();
    vi.stubGlobal("navigator", { onLine: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    __setIpcBridgeForTests(undefined);
    delete document.documentElement.dataset.avaPlatform;
    PlatformRegistry.resetForTests();
    JobSession.__resetForTests();
  });

  it("holds auth and job egress until marker and bridge arrive", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("__electrobunWebviewId", 1);
    const { router } = _createRouter();
    const { bridge, sentChannels } = _createDesktopBridge({
      getAuthSession: () => {
        return _makeSession(USER_A);
      },
      getJobSession: () => {
        return _makeDesktopSnap({ userId: USER_A, generation: 3 });
      },
    });
    render(
      <PlatformProvider>
        <AuthProbe router={router} />
      </PlatformProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(webAuthCalls).toHaveLength(0);
    expect(sentChannels).toHaveLength(0);
    expect(PlatformRegistry.getImpls().authProvider).toBe(DesktopAuthProvider);
    expect(JobSession.getSnapshot().state).toBe("checking");

    await act(async () => {
      document.documentElement.dataset.avaPlatform = "desktop";
      __setIpcBridgeForTests(bridge);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(webAuthCalls).toHaveLength(0);
    expect(screen.getByTestId("auth-user")).toHaveTextContent(USER_A);
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "desktop", userId: USER_A, mainGeneration: 3 },
    });
  });

  it("prevents a late initial lookup from replacing user B", async () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    let resolveInitial!: (value: PlatformSession | undefined) => void;
    const initialLookup = new Promise<PlatformSession | undefined>((res) => {
      resolveInitial = res;
    });
    const controllable = _installProvider(() => {
      return initialLookup;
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

  it("retries unavailable initial auth via recovery timer", async () => {
    vi.useFakeTimers();
    document.documentElement.dataset.avaPlatform = "desktop";
    let keychainBooted = false;
    const { bridge } = _createDesktopBridge({
      getAuthSession: () => {
        keychainBooted = true;
        return _makeSession(USER_A);
      },
      getJobSession: () => {
        return keychainBooted
          ? _makeDesktopSnap({ userId: USER_A, generation: 1 })
          : { kind: "signedOut" };
      },
    });
    render(
      <PlatformProvider>
        <AuthProbe router={_createRouter().router} />
      </PlatformProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(keychainBooted).toBe(false);
    __setIpcBridgeForTests(bridge);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(keychainBooted).toBe(true);
    expect(screen.getByTestId("auth-user")).toHaveTextContent(USER_A);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("notifies JobSession of offline sign-out before suppression", async () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    const controllable = _installProvider(async () => {
      return _makeSession(USER_A);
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

  it("keeps redirect UX, unmounts cleanly, and keeps one StrictMode sub", async () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    const controllable = _installProvider(async () => {
      return undefined;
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

  it("avoids web auth and readiness when PlatformProvider is missing", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    render(<AuthProbe router={_createRouter().router} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(webAuthCalls).toHaveLength(0);
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(JobSession.getSnapshot().scope).toBeUndefined();
  });
});
