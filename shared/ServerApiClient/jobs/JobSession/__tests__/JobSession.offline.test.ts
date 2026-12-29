/**
 * Offline-to-online recovery tests for `JobSession` ensuring ordinary network
 * drops do not force unnecessary token refreshes while preserving prior
 * forced-refresh requirements.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { WebSessionRefreshResult } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";

describe("JobSession offline-to-online return", () => {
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

  it("returns an unexpired web owner to ready without forcing refresh after offline/online", async () => {
    vi.useFakeTimers();
    const refreshWebSession = vi.fn<() => Promise<WebSessionRefreshResult>>(
      async () => {
        return {
          kind: "session",
          userId: "user-a",
          expiresAt: now + 60_000,
        };
      },
    );
    JobSession.__configureForTests({
      ...baseDeps(),
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: async () => {
        return { kind: "session", userId: "user-a", expiresAt: now + 60_000 };
      },
      refreshWebSession,
    });

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    const unsubscribe = JobSession.subscribe(() => {});
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("ready");

    online = false;
    eventTarget.dispatchEvent(new Event("offline"));
    expect(JobSession.getSnapshot().state).toBe("suspended");

    online = true;
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);

    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(refreshWebSession).not.toHaveBeenCalled();

    unsubscribe();
    detachRoot();
  });

  it("returns an unexpired desktop owner to ready via inspect without recover after offline/online", async () => {
    vi.useFakeTimers();
    const callDesktopSession = vi.fn(
      async (
        _request: Readonly<{ kind: string }>,
      ): Promise<DesktopSession> => {
        return {
          kind: "session",
          owner: { userId: "user-a", generation: 1 },
          mode: "online",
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

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    const unsubscribe = JobSession.subscribe(() => {});
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    expect(JobSession.getSnapshot().state).toBe("ready");

    online = false;
    eventTarget.dispatchEvent(new Event("offline"));
    expect(JobSession.getSnapshot().state).toBe("suspended");

    online = true;
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);

    expect(JobSession.getSnapshot().state).toBe("ready");
    const requestKinds = callDesktopSession.mock.calls.map(([request]) => {
      return request.kind;
    });
    expect(requestKinds).toEqual(["inspect", "inspect"]);

    unsubscribe();
    detachRoot();
  });

  it("preserves forced refresh across offline/online after a 401 suspension", async () => {
    vi.useFakeTimers();
    const refreshWebSession = vi.fn<() => Promise<WebSessionRefreshResult>>(
      async () => {
        return {
          kind: "session",
          userId: "user-a",
          expiresAt: now + 120_000,
        };
      },
    );
    JobSession.__configureForTests({
      ...baseDeps(),
      waitForPlatform: async () => {
        return "web";
      },
      readWebSession: async () => {
        return { kind: "session", userId: "user-a", expiresAt: now + 60_000 };
      },
      refreshWebSession,
    });

    const detachRoot = JobSession.attachRoot({
      onBootstrapRetry: async () => {},
    });
    JobSession.observe("SIGNED_IN", "user-a");
    await vi.advanceTimersByTimeAsync(0);
    const readySnapshot = JobSession.getSnapshot();
    expect(readySnapshot.state).toBe("ready");

    // 401 suspension sets requiresForcedRefresh while offline blocks recovery.
    online = false;
    JobSession.suspend({
      scope: readySnapshot.scope!,
      revision: readySnapshot.revision,
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");

    eventTarget.dispatchEvent(new Event("offline"));
    const unsubscribe = JobSession.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshWebSession).not.toHaveBeenCalled();

    online = true;
    eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);

    expect(refreshWebSession).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("ready");

    unsubscribe();
    detachRoot();
  });
});
