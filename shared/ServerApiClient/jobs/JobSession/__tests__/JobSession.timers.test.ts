/**
 * Timer, online/offline, proactive-refresh gating, and teardown unit tests for
 * `JobSession`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type {
  JobScope,
  WebSessionRefreshResult,
} from "$/ServerApiClient/jobs/JobSession/JobSession.ts";

describe("JobSession timers and teardown", () => {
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

    // Mounted root without a job consumer reads expired session, no refresh.
    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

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
    detachRoot();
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

  it("skips deferred verification when a subscriber unsubscribes before microtasks drain", async () => {
    vi.useFakeTimers();
    const refreshMock = vi.fn<() => Promise<WebSessionRefreshResult>>(
      async () => {
        return { kind: "failed" };
      },
    );
    const readWebSession = vi.fn(async () => {
      return {
        kind: "session" as const,
        userId: "user-a",
        expiresAt: now - 1_000,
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
    JobSession.setWebRefresher(refreshMock);

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(readWebSession).toHaveBeenCalledTimes(1);

    // Subscribe and immediately unsubscribe before microtasks drain.
    const unsub = JobSession.subscribe(() => {});
    unsub();
    await vi.advanceTimersByTimeAsync(0);

    expect(refreshMock).not.toHaveBeenCalled();
    expect(readWebSession).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    detachRoot();
  });
});
