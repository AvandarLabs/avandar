/**
 * Boot and desktop-readiness integration tests for `useAuth` mounted inside
 * `PlatformProvider`: delayed marker/bridge boot, recovery timer bootstrap
 * retry after late bridge, and missing-provider safety.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PlatformProvider } from "@/config/platform/PlatformProvider/PlatformProvider";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { useAuth } from "@/hooks/auth/useAuth";
import { act, render, screen } from "@/test-utils";
import type { IpcBridge } from "$/platform/ipc/client";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { ReplyEnvelope, RequestEnvelope } from "$/platform/ipc/envelopes";
import type { Session as PlatformSession } from "$/platform/types/AuthProvider.types";
import type { AnyRouter } from "@tanstack/react-router";

const USER_A = "11111111-1111-4111-8111-111111111111";
const webAuthCalls = vi.hoisted(() => {
  return [] as string[];
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        webAuthCalls.push("db");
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

function _createRouter(): AnyRouter {
  return createPartialDoubleForTest<AnyRouter>({
    invalidate: vi.fn(),
    navigate: vi.fn(),
    state: { location: { search: "" } },
  });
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

type Props = {
  router: AnyRouter;
};

function AuthProbe({ router }: Props): JSX.Element {
  const { user } = useAuth(router);
  return <div data-testid="auth-user">{user?.id ?? "none"}</div>;
}

describe("useAuth boot readiness", () => {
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
        <AuthProbe router={_createRouter()} />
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
        <AuthProbe router={_createRouter()} />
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

  it("recovers unavailable initial auth when the browser comes online", async () => {
    vi.useFakeTimers();
    document.documentElement.dataset.avaPlatform = "desktop";
    const { bridge } = _createDesktopBridge({
      getAuthSession: () => {
        return _makeSession(USER_A);
      },
      getJobSession: () => {
        return _makeDesktopSnap({ userId: USER_A, generation: 1 });
      },
    });
    render(
      <PlatformProvider>
        <AuthProbe router={_createRouter()} />
      </PlatformProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_100);
    });
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(screen.getByTestId("auth-user")).toHaveTextContent("none");

    __setIpcBridgeForTests(bridge);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.getByTestId("auth-user")).toHaveTextContent(USER_A);
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(webAuthCalls).toHaveLength(0);
  });

  it("avoids web auth and readiness when PlatformProvider is missing", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    render(<AuthProbe router={_createRouter()} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(webAuthCalls).toHaveLength(0);
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(JobSession.getSnapshot().scope).toBeUndefined();
  });
});
