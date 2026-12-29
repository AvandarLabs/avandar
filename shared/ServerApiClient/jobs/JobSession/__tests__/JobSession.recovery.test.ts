/**
 * Recovery, coalescing, bootstrap-retry, and timer lifecycle unit tests for
 * `JobSession`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type {
  JobScope,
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

describe("JobSession recovery and coalescing", () => {
  let online = true;
  let now = 10_000;
  let eventTarget: EventTarget;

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

  it("keeps suspended owner across failed recovery and resumes after forced refresh", async () => {
    let readResult: WebSessionReadResult = {
      kind: "session",
      userId: "user-a",
      expiresAt: now + 60_000,
    };
    const refreshMock = vi.fn<() => Promise<WebSessionRefreshResult>>(
      async () => {
        return { kind: "failed" };
      },
    );
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return online;
      },
      eventTarget,
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: async () => {
        return readResult;
      },
    });
    JobSession.setWebRefresher(refreshMock);

    JobSession.observe("SIGNED_IN", "user-a");
    await JobSession.recheck();
    const ready = JobSession.getSnapshot();
    const scopeA = ready.scope!;

    JobSession.suspend({ scope: scopeA, revision: ready.revision });
    const suspended = JobSession.getSnapshot();
    expect(suspended).toMatchObject({ scope: scopeA, state: "suspended" });
    expect(suspended.revision).toBeGreaterThan(ready.revision);
    expect(JobSession.isCurrent(scopeA, ready.revision)).toBe(false);

    // Stale ticket from an earlier revision is inert.
    JobSession.suspend({ scope: scopeA, revision: ready.revision });
    expect(JobSession.getSnapshot()).toBe(suspended);

    readResult = { kind: "session", userId: "user-a", expiresAt: now + 60_000 };
    await JobSession.recheck();
    const afterFailed = JobSession.getSnapshot();
    expect(afterFailed).toMatchObject({ scope: scopeA, state: "suspended" });
    expect(afterFailed.revision).toBeGreaterThan(suspended.revision);
    expect(refreshMock).toHaveBeenCalledTimes(1);

    refreshMock.mockResolvedValueOnce({
      kind: "session",
      userId: "user-a",
      expiresAt: now + 120_000,
    });
    await JobSession.recheck();
    expect(JobSession.getSnapshot()).toMatchObject({
      scope: scopeA,
      state: "ready",
    });
  });

  it("coalesces checks and ignores a stale failure resolving after user B takes over", async () => {
    const firstCheck = _createDeferred<WebSessionReadResult>();
    const readWebSession = vi
      .fn<() => Promise<WebSessionReadResult>>()
      .mockReturnValueOnce(firstCheck.promise)
      .mockResolvedValue({
        kind: "session",
        userId: "user-b",
        expiresAt: now + 60_000,
      });
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return online;
      },
      eventTarget,
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession,
    });

    JobSession.observe("SIGNED_IN", "user-a");
    expect(readWebSession).not.toHaveBeenCalled();
    const check1 = JobSession.recheck();
    const check2 = JobSession.recheck();
    await Promise.resolve();
    expect(readWebSession).toHaveBeenCalledTimes(1);

    JobSession.observe("SIGNED_IN", "user-b");
    await JobSession.recheck();
    const scopeB = JobSession.getSnapshot();
    expect(scopeB.state).toBe("ready");
    expect(scopeB.scope?.userId).toBe("user-b");

    firstCheck.resolve({ kind: "failed" });
    await Promise.all([check1, check2]);
    expect(JobSession.getSnapshot()).toBe(scopeB);
  });

  it("coalesces post-bootstrap verification into a single flight without orphaning abort signals", async () => {
    const waitSignals: AbortSignal[] = [];
    const readDeferred = _createDeferred<WebSessionReadResult>();
    const readWebSession = vi.fn(() => {
      return readDeferred.promise;
    });
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return online;
      },
      eventTarget,
      waitForPlatform: async (signal) => {
        if (signal) {
          waitSignals.push(signal);
        }
        return "web";
      },
      readWebSession,
    });

    const detach = JobSession.attachRoot({
      onBootstrapRetry: async () => {
        JobSession.observe("INITIAL_SESSION", "user-a");
      },
    });
    JobSession.markRootBootstrapPending();

    const recheckPromise = JobSession.recheck();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // Deferred check from observe + recheck must coalesce to one verification.
    expect(readWebSession).toHaveBeenCalledTimes(1);
    expect(waitSignals).toHaveLength(1);

    readDeferred.resolve({
      kind: "session",
      userId: "user-a",
      expiresAt: now + 60_000,
    });
    await recheckPromise;
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(waitSignals[0]?.aborted).toBe(false);
    detach();
  });

  it("exits transition into pending bootstrap on failed-transition unavailable reprobe", async () => {
    vi.useFakeTimers();
    let probeReady = false;
    const readWebSession = vi.fn(async () => {
      return {
        kind: "session" as const,
        userId: "user-a",
        expiresAt: now + 60_000,
      };
    });
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return online;
      },
      eventTarget,
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession,
    });

    const onBootstrapRetry = vi.fn(async () => {
      if (!probeReady) {
        JobSession.markRootBootstrapPending();
        return;
      }
      JobSession.observe("INITIAL_SESSION", "user-a");
    });
    const detach = JobSession.attachRoot({ onBootstrapRetry });

    JobSession.beginTransition();
    // Plain markRootBootstrapPending cannot break an active transition.
    JobSession.markRootBootstrapPending();
    expect(vi.getTimerCount()).toBe(0);

    // Failed-transition unavailable reprobe exits transition and starts recovery.
    JobSession.markRootBootstrapPending({ fromFailedTransition: true });
    expect(vi.getTimerCount()).toBe(1);

    probeReady = true;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onBootstrapRetry).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "web", userId: "user-a", generation: 1 },
    });
    detach();
  });

  it("bounds recovery to one 30 s timer with a consumer and avoids proactive refresh without one", async () => {
    vi.useFakeTimers();
    const refreshMock = vi.fn<() => Promise<WebSessionRefreshResult>>(
      async () => {
        return { kind: "failed" };
      },
    );
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return online;
      },
      eventTarget,
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: async () => {
        return { kind: "session", userId: "user-a", expiresAt: now - 1_000 };
      },
    });
    JobSession.setWebRefresher(refreshMock);

    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(60_000);
    eventTarget.dispatchEvent(new Event("online"));
    await Promise.resolve();
    expect(refreshMock).not.toHaveBeenCalled();

    const notifications: string[] = [];
    const unsubscribe = JobSession.subscribe(() => {
      notifications.push(JobSession.getSnapshot().state);
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("suspended");

    online = false;
    eventTarget.dispatchEvent(new Event("offline"));
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refreshMock).toHaveBeenCalledTimes(1);

    online = true;
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshMock).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(1);

    refreshMock.mockResolvedValueOnce({
      kind: "session",
      userId: "user-a",
      expiresAt: now + 60_000,
    });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(vi.getTimerCount()).toBe(0);

    JobSession.observe("SIGNED_OUT", undefined);
    expect(notifications.at(-1)).toBe("signedOut");

    unsubscribe();
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(refreshMock).toHaveBeenCalledTimes(3);
    const staleScope: JobScope = {
      platform: "web",
      userId: "user-a",
      generation: 1,
    };
    expect(JobSession.isCurrent(staleScope, 1)).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
