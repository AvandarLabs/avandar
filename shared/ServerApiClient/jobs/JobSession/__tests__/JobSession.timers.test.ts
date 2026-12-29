/**
 * Timer, online/offline, proactive-refresh gating, and teardown unit tests for
 * `JobSession`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  JobScope,
  WebSessionRefreshResult,
} from "$/ServerApiClient/jobs/JobSession/JobSession.ts";

function _trackEventTargetListeners(eventTarget: EventTarget): () => number {
  let count = 0;
  const origAdd = eventTarget.addEventListener.bind(eventTarget);
  const origRemove = eventTarget.removeEventListener.bind(eventTarget);
  vi.spyOn(eventTarget, "addEventListener").mockImplementation(
    (type, listener, opts) => {
      count += 1;
      origAdd(type, listener, opts);
    },
  );
  vi.spyOn(eventTarget, "removeEventListener").mockImplementation(
    (type, listener, opts) => {
      count -= 1;
      origRemove(type, listener, opts);
    },
  );
  return () => {
    return count;
  };
}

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

  it("bounds recovery to one 30 s timer with a consumer and avoids proactive refresh without one", async () => {
    vi.useFakeTimers();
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
      ...baseDeps(),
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

  it("notifies passive listeners synchronously without triggering forced refresh, recovery timers, or network probes", async () => {
    vi.useFakeTimers();
    const getWindowListeners = _trackEventTargetListeners(eventTarget);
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

    const passiveStates: string[] = [];
    const unsubPassive = JobSession.subscribe(
      () => {
        passiveStates.push(JobSession.getSnapshot().state);
      },
      { passive: true },
    );
    expect(getWindowListeners()).toBe(0);

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(passiveStates).toContain("suspended");
    expect(refreshMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(60_000);
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    // An active consumer joining while passive is attached starts recovery.
    const unsubActive = JobSession.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);

    // When the last active consumer leaves, timers and probes stop cleanly.
    unsubActive();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    detachRoot();
    expect(getWindowListeners()).toBe(0);

    // Passive listener still receives synchronous sign-out notifications.
    JobSession.observe("SIGNED_OUT", undefined);
    expect(passiveStates.at(-1)).toBe("signedOut");
    unsubPassive();
  });

  it("aborts in-flight consumer-driven desktop recovery and detaches network listeners when the last active consumer leaves", async () => {
    vi.useFakeTimers();
    const getWindowListeners = _trackEventTargetListeners(eventTarget);
    let recoverSignal: AbortSignal | undefined;
    let resolveRecover!: (value: DesktopSession) => void;
    const recoverPromise = new Promise<DesktopSession>((resolve) => {
      resolveRecover = resolve;
    });
    const callDesktopSession = vi.fn(
      async (
        request: Readonly<{ kind: string }>,
        signal?: AbortSignal,
      ): Promise<DesktopSession> => {
        if (request.kind === "recover") {
          recoverSignal = signal;
          return recoverPromise;
        }
        return {
          kind: "session",
          owner: { userId: "user-a", generation: 1 },
          mode: "offline-cached",
          expiresAt: now + 60_000,
        };
      },
    );
    JobSession.__configureForTests({
      ...baseDeps(),
      isDesktopHost: () => {
        return true;
      },
      waitForPlatform: async () => {
        return "desktop";
      },
      callDesktopSession,
    });

    const passiveNotifications: string[] = [];
    const unsubPassive = JobSession.subscribe(
      () => {
        passiveNotifications.push(JobSession.getSnapshot().state);
      },
      { passive: true },
    );
    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(callDesktopSession).toHaveBeenCalledTimes(1);
    detachRoot();
    expect(getWindowListeners()).toBe(0);

    const unsubActive = JobSession.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(recoverSignal).toBeDefined();
    expect(recoverSignal?.aborted).toBe(false);
    expect(getWindowListeners()).toBe(2);

    const countBeforeUnsub = passiveNotifications.length;
    unsubActive();
    expect(recoverSignal?.aborted).toBe(true);
    expect(getWindowListeners()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    resolveRecover({
      kind: "session",
      owner: { userId: "user-a", generation: 1 },
      mode: "online",
      expiresAt: now + 60_000,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(passiveNotifications).toHaveLength(countBeforeUnsub);
    expect(vi.getTimerCount()).toBe(0);
    unsubPassive();
  });
});
