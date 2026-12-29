/**
 * Coalescing edge-case tests for `JobSession`: root-coalesced checks surviving
 * active-consumer unsubscribe during read/inspect and concurrent explicit
 * `recheck()` calls arriving after `skippedForcedRefresh` is set.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

function _createDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("JobSession check coalescing", () => {
  let online = true;
  let now = 10_000;
  let eventTarget: EventTarget;

  const makeDesktopSession = (
    mode: "online" | "offline-cached",
  ): DesktopSession => {
    return {
      kind: "session",
      owner: { userId: "user-a", generation: 1 },
      mode,
      expiresAt: now + 60_000,
    };
  };

  beforeEach(() => {
    online = true;
    now = 10_000;
    eventTarget = new EventTarget();
    JobSession.__resetForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    JobSession.__resetForTests();
  });

  const baseDeps = () => {
    return {
      now: () => {
        return now;
      },
      isOnline: () => {
        return online;
      },
      eventTarget,
      isDesktopHost: () => {
        return true;
      },
      waitForPlatform: async () => {
        return "desktop" as const;
      },
    };
  };

  it("preserves a root-coalesced check when the active consumer unsubscribes during inspect and skips forced refresh", async () => {
    vi.useFakeTimers();
    const inspectGate = _createDeferred<DesktopSession>();
    let inspectCalls = 0;
    let inspectSignal: AbortSignal | undefined;
    const recoverCalls: string[] = [];
    JobSession.__configureForTests({
      ...baseDeps(),
      callDesktopSession: async (request, signal) => {
        if (request.kind === "recover") {
          recoverCalls.push(request.kind);
          return makeDesktopSession("online");
        }
        inspectCalls += 1;
        inspectSignal = signal;
        return inspectGate.promise;
      },
    });

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    online = false;
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(inspectCalls).toBe(0);

    // Active consumer starts non-explicit inspect, then root coalesces onto it.
    online = true;
    const unsubActive = JobSession.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(inspectCalls).toBe(1);
    expect(inspectSignal?.aborted).toBe(false);

    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(inspectCalls).toBe(1);

    // Consumer leaves mid-inspect: root check must survive and skip recover.
    unsubActive();
    expect(inspectSignal?.aborted).toBe(false);

    inspectGate.resolve(makeDesktopSession("offline-cached"));
    await vi.advanceTimersByTimeAsync(0);

    expect(JobSession.getSnapshot()).toMatchObject({
      state: "suspended",
      scope: { platform: "desktop", userId: "user-a", mainGeneration: 1 },
    });
    expect(recoverCalls).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    detachRoot();
  });

  it("waits for follow-up recovery on both concurrent recheck calls arriving after skippedForcedRefresh is set", async () => {
    vi.useFakeTimers();
    const inspectGate = _createDeferred<DesktopSession>();
    const recoverGate = _createDeferred<DesktopSession>();
    let inspectCalls = 0;
    let recoverCalls = 0;
    JobSession.__configureForTests({
      ...baseDeps(),
      callDesktopSession: async (request) => {
        if (request.kind === "recover") {
          recoverCalls += 1;
          return recoverGate.promise;
        }
        inspectCalls += 1;
        return inspectCalls === 1
          ? inspectGate.promise
          : makeDesktopSession("offline-cached");
      },
    });

    let firstRecheck: Promise<void> | undefined;
    let secondRecheck: Promise<void> | undefined;
    let firstSettled = false;
    let secondSettled = false;
    const unsubPassive = JobSession.subscribe(
      () => {
        if (
          firstRecheck === undefined &&
          JobSession.getSnapshot().state === "suspended"
        ) {
          firstRecheck = JobSession.recheck().then(() => {
            firstSettled = true;
          });
          secondRecheck = JobSession.recheck().then(() => {
            secondSettled = true;
          });
        }
      },
      { passive: true },
    );
    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });

    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(inspectCalls).toBe(1);

    inspectGate.resolve(makeDesktopSession("offline-cached"));
    await vi.advanceTimersByTimeAsync(0);

    expect(recoverCalls).toBe(1);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(firstSettled).toBe(false);
    expect(secondSettled).toBe(false);

    recoverGate.resolve(makeDesktopSession("online"));
    await Promise.all([firstRecheck, secondRecheck]);

    expect(firstSettled).toBe(true);
    expect(secondSettled).toBe(true);
    expect(recoverCalls).toBe(1);
    expect(JobSession.getSnapshot().state).toBe("ready");
    unsubPassive();
    detachRoot();
  });
});
