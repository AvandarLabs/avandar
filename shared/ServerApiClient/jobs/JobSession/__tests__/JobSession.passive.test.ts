/**
 * Passive-subscription, explicit `recheck()` preservation across teardown,
 * and mid-flight active-consumer unsubscribe gating tests for `JobSession`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  WebSessionReadResult,
  WebSessionRefreshResult,
} from "$/ServerApiClient/jobs/JobSession/JobSession.ts";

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

describe("JobSession passive subscriptions and explicit recheck preservation", () => {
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
    };
  };

  it("preserves an explicit recheck when the last active consumer unsubscribes without a root", async () => {
    vi.useFakeTimers();
    const recoverGate = _createDeferred<DesktopSession>();
    let recoverSignal: AbortSignal | undefined;
    JobSession.__configureForTests({
      ...baseDeps(),
      isDesktopHost: () => {
        return true;
      },
      waitForPlatform: async () => {
        return "desktop";
      },
      callDesktopSession: async (request, signal) => {
        if (request.kind === "recover") {
          recoverSignal = signal;
          return recoverGate.promise;
        }
        return makeDesktopSession("offline-cached");
      },
    });

    const unsubPassive = JobSession.subscribe(() => {}, { passive: true });
    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    detachRoot();

    // Consumer starts desktop recover; explicit recheck coalesces and upgrades.
    const unsubActive = JobSession.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(recoverSignal?.aborted).toBe(false);

    const recheckPromise = JobSession.recheck();
    unsubActive();
    expect(recoverSignal?.aborted).toBe(false);

    recoverGate.resolve(makeDesktopSession("online"));
    await recheckPromise;
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(vi.getTimerCount()).toBe(0);
    unsubPassive();
  });

  it("preserves explicit recheck across detachRoot and clears aborted non-explicit inFlightCheck", async () => {
    vi.useFakeTimers();
    const explicitRead = _createDeferred<WebSessionReadResult>();
    JobSession.__configureForTests({
      ...baseDeps(),
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: () => {
        return explicitRead.promise;
      },
    });

    const detachRoot1 = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    const explicitPromise = JobSession.recheck();
    await vi.advanceTimersByTimeAsync(0);
    detachRoot1();

    explicitRead.resolve({
      kind: "session",
      userId: "user-a",
      expiresAt: now + 60_000,
    });
    await explicitPromise;
    expect(JobSession.getSnapshot().state).toBe("ready");

    // Aborting a non-explicit root check on detachRoot must not poison recheck.
    JobSession.__resetForTests();
    const firstRead = _createDeferred<WebSessionReadResult>();
    const secondRead = _createDeferred<WebSessionReadResult>();
    const readWebSession = vi
      .fn<() => Promise<WebSessionReadResult>>()
      .mockReturnValueOnce(firstRead.promise)
      .mockReturnValueOnce(secondRead.promise);
    JobSession.__configureForTests({
      ...baseDeps(),
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession,
    });

    const detachRoot2 = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(readWebSession).toHaveBeenCalledTimes(1);

    detachRoot2();
    const recoveryRecheck = JobSession.recheck();
    await vi.advanceTimersByTimeAsync(0);
    expect(readWebSession).toHaveBeenCalledTimes(2);

    secondRead.resolve({
      kind: "session",
      userId: "user-a",
      expiresAt: now + 60_000,
    });
    await recoveryRecheck;
    expect(JobSession.getSnapshot().state).toBe("ready");

    firstRead.resolve({ kind: "failed" });
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("skips web forced refresh when the last active consumer leaves while a root read is in flight", async () => {
    vi.useFakeTimers();
    const readGate = _createDeferred<WebSessionReadResult>();
    const refreshMock = vi.fn<() => Promise<WebSessionRefreshResult>>(
      async () => {
        return { kind: "failed" };
      },
    );
    JobSession.__configureForTests({
      ...baseDeps(),
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: () => {
        return readGate.promise;
      },
    });
    JobSession.setWebRefresher(refreshMock);

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    const unsubPassive = JobSession.subscribe(() => {}, { passive: true });
    const unsubActive = JobSession.subscribe(() => {});
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);

    unsubActive();
    readGate.resolve({
      kind: "session",
      userId: "user-a",
      expiresAt: now - 1_000,
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(refreshMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    unsubPassive();
    detachRoot();
  });

  it("skips desktop recover on inspect-phase unsubscribe and aborts consumer-only recover when consumer leaves", async () => {
    vi.useFakeTimers();
    const inspectGate = _createDeferred<DesktopSession>();
    const recoverCalls: string[] = [];
    JobSession.__configureForTests({
      ...baseDeps(),
      isDesktopHost: () => {
        return true;
      },
      waitForPlatform: async () => {
        return "desktop";
      },
      callDesktopSession: async (request) => {
        if (request.kind === "recover") {
          recoverCalls.push(request.kind);
        }
        return inspectGate.promise;
      },
    });

    const detachRoot1 = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    const unsubActive1 = JobSession.subscribe(() => {});
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);

    unsubActive1();
    inspectGate.resolve(makeDesktopSession("offline-cached"));
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(recoverCalls).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    detachRoot1();

    // Consumer leaves mid-recover on a root-started check while root remains.
    JobSession.__resetForTests();
    const recoverGate = _createDeferred<DesktopSession>();
    let recoverSignal: AbortSignal | undefined;
    JobSession.__configureForTests({
      ...baseDeps(),
      isDesktopHost: () => {
        return true;
      },
      waitForPlatform: async () => {
        return "desktop";
      },
      callDesktopSession: async (request, signal) => {
        if (request.kind === "recover") {
          recoverSignal = signal;
          return recoverGate.promise;
        }
        return makeDesktopSession("offline-cached");
      },
    });

    const detachRoot2 = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    const unsubActive2 = JobSession.subscribe(() => {});
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(recoverSignal?.aborted).toBe(false);

    unsubActive2();
    expect(recoverSignal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    recoverGate.resolve(makeDesktopSession("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    detachRoot2();
  });

  it("skips forced refresh after pending bootstrap if the last active consumer unsubscribes mid-bootstrap", async () => {
    vi.useFakeTimers();
    const bootstrapGate = _createDeferred<void>();
    const refreshMock = vi.fn<() => Promise<WebSessionRefreshResult>>(
      async () => {
        return { kind: "failed" };
      },
    );
    JobSession.__configureForTests({
      ...baseDeps(),
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: async () => {
        return { kind: "session", userId: "user-a", expiresAt: now - 1_000 };
      },
    });
    JobSession.setWebRefresher(refreshMock);

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {
        await bootstrapGate.promise;
        JobSession.observe("INITIAL_SESSION", "user-a");
      },
    });
    const unsubActive = JobSession.subscribe(() => {});
    JobSession.markRootBootstrapPending();
    eventTarget.dispatchEvent(new Event("online"));

    unsubActive();
    bootstrapGate.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(refreshMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    detachRoot();
  });
});
