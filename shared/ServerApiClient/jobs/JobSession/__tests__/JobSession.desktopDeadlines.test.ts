/**
 * Desktop IPC inspect/recover deadline split and verified-online main recovery
 * tests for `JobSession`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { IpcBridge } from "$/platform/ipc/client.ts";
import type {
  BackgroundJobSessionRequest,
  DesktopSession,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  ReplyEnvelope,
  RequestEnvelope,
} from "$/platform/ipc/envelopes.ts";

const USER_A_UUID = "11111111-1111-4111-8111-111111111111";

type PendingSessionIpc = {
  id: string;
  request: BackgroundJobSessionRequest;
  deliver: (result: DesktopSession) => void;
  removeSpy: ReturnType<typeof vi.fn>;
};

function _createSessionIpcBridge(
  onRequest: (entry: PendingSessionIpc) => void,
): IpcBridge {
  const listeners = new Map<
    string,
    { callback: (msg: unknown) => void; removeSpy: ReturnType<typeof vi.fn> }
  >();
  return {
    once: (channel, callback, requestId) => {
      const key = `${channel}:${requestId ?? ""}`;
      const removeSpy = vi.fn(() => {
        listeners.delete(key);
      });
      listeners.set(key, { callback, removeSpy });
      return removeSpy;
    },
    send: (channel, message) => {
      const env = message as RequestEnvelope;
      const key = `${channel}.reply:${env.id}`;
      const registered = listeners.get(key);
      const removeSpy = registered?.removeSpy ?? vi.fn();
      onRequest({
        id: env.id,
        request: env.payload as BackgroundJobSessionRequest,
        removeSpy,
        deliver: (result) => {
          listeners.get(key)?.callback({
            id: env.id,
            ok: true,
            result,
          } satisfies ReplyEnvelope);
        },
      });
    },
  };
}

function _configureDefaultDesktopBridgeSession(): void {
  JobSession.__configureForTests({
    now: Date.now,
    isOnline: () => {
      return true;
    },
    isDesktopHost: () => {
      return true;
    },
    isDesktop: () => {
      return true;
    },
    waitForPlatform: async () => {
      return "desktop";
    },
  });
}

describe("JobSession desktop deadlines and online recovery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    __setIpcBridgeForTests(undefined);
    JobSession.__resetForTests();
  });

  afterEach(() => {
    __setIpcBridgeForTests(undefined);
    JobSession.__resetForTests();
    vi.useRealTimers();
  });

  it("allows slow desktop recover reply at 20 s without timing out at 15 s", async () => {
    const recoverEntries: PendingSessionIpc[] = [];
    const bridge = _createSessionIpcBridge((entry) => {
      if (entry.request.kind === "inspect") {
        queueMicrotask(() => {
          entry.deliver({
            kind: "session",
            owner: { userId: USER_A_UUID, generation: 1 },
            mode: "offline-cached",
            expiresAt: Date.now() + 600_000,
          });
        });
        return;
      }
      recoverEntries.push(entry);
    });
    __setIpcBridgeForTests(bridge);
    _configureDefaultDesktopBridgeSession();

    JobSession.observe("SIGNED_IN", USER_A_UUID);
    const pending = JobSession.recheck();
    await vi.advanceTimersByTimeAsync(15_000);

    expect(recoverEntries).toHaveLength(1);
    expect(recoverEntries[0]!.removeSpy).not.toHaveBeenCalled();
    expect(JobSession.getSnapshot().state).toBe("suspended");

    await vi.advanceTimersByTimeAsync(5_000);
    expect(recoverEntries[0]!.removeSpy).not.toHaveBeenCalled();
    recoverEntries[0]!.deliver({
      kind: "session",
      owner: { userId: USER_A_UUID, generation: 1 },
      mode: "online",
      expiresAt: Date.now() + 600_000,
    });
    await pending;

    expect(recoverEntries).toHaveLength(1);
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "desktop", userId: USER_A_UUID, mainGeneration: 1 },
    });
  });

  it("times out a lost desktop recover reply at 120 s, cleans up listener, and retries after 30 s", async () => {
    const recoverEntries: PendingSessionIpc[] = [];
    let inspectCount = 0;
    const bridge = _createSessionIpcBridge((entry) => {
      if (entry.request.kind === "inspect") {
        inspectCount += 1;
        queueMicrotask(() => {
          entry.deliver({
            kind: "session",
            owner: { userId: USER_A_UUID, generation: 1 },
            mode: "offline-cached",
            expiresAt: Date.now() + 600_000,
          });
        });
        return;
      }
      recoverEntries.push(entry);
      if (recoverEntries.length === 2) {
        queueMicrotask(() => {
          entry.deliver({
            kind: "session",
            owner: { userId: USER_A_UUID, generation: 1 },
            mode: "online",
            expiresAt: Date.now() + 600_000,
          });
        });
      }
    });
    __setIpcBridgeForTests(bridge);
    _configureDefaultDesktopBridgeSession();

    const unsub = JobSession.subscribe(() => {});
    JobSession.observe("SIGNED_IN", USER_A_UUID);
    await vi.advanceTimersByTimeAsync(0);
    expect(inspectCount).toBe(1);
    expect(recoverEntries).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(20_000);
    expect(recoverEntries[0]!.removeSpy).not.toHaveBeenCalled();
    expect(JobSession.getSnapshot().state).toBe("suspended");

    await vi.advanceTimersByTimeAsync(99_999);
    expect(recoverEntries[0]!.removeSpy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(recoverEntries[0]!.removeSpy).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(recoverEntries).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(inspectCount).toBe(2);
    expect(recoverEntries).toHaveLength(2);
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "desktop", userId: USER_A_UUID, mainGeneration: 1 },
    });
    unsub();
  });

  it("transitions suspended desktop owner directly to ready with 0 recover calls when main is already online", async () => {
    const requests: string[] = [];
    const callDesktopSession = vi.fn(
      async (
        request: Readonly<BackgroundJobSessionRequest>,
      ): Promise<DesktopSession> => {
        requests.push(request.kind);
        return {
          kind: "session",
          owner: { userId: USER_A_UUID, generation: 1 },
          mode: "online",
          expiresAt: Date.now() + 600_000,
        };
      },
    );
    JobSession.__configureForTests({
      now: Date.now,
      isOnline: () => {
        return true;
      },
      isDesktopHost: () => {
        return true;
      },
      waitForPlatform: async () => {
        return "desktop";
      },
      callDesktopSession,
    });

    const unsub = JobSession.subscribe(() => {});
    JobSession.observe("SIGNED_IN", USER_A_UUID);
    await JobSession.recheck();
    const ready = JobSession.getSnapshot();
    expect(ready.state).toBe("ready");

    // Explicit suspend sets requiresForcedRefresh=true while main is online.
    JobSession.suspend({ scope: ready.scope!, revision: ready.revision });
    expect(JobSession.getSnapshot().state).toBe("suspended");
    requests.length = 0;

    await JobSession.recheck();
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: ready.scope,
    });
    expect(requests).toEqual(["inspect"]);

    // 30 s recovery tick also recognizes verified online main without recover.
    const ready2 = JobSession.getSnapshot();
    JobSession.suspend({ scope: ready2.scope!, revision: ready2.revision });
    requests.length = 0;

    await vi.advanceTimersByTimeAsync(30_000);
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: ready.scope,
    });
    expect(requests).toEqual(["inspect"]);
    unsub();
  });
});
