/**
 * Unit tests for `JobSession`, covering web and desktop scope ownership,
 * revision fencing, suspended-owner recovery, forced refresh gating, stale
 * result isolation, single recovery timer behavior, and clean teardown.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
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

describe("JobSession", () => {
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

  it("preserves scope on repeating same-session events and retires on sign-out or new login", async () => {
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
        return { kind: "session", userId: "user-a", expiresAt: now + 60_000 };
      },
    });

    JobSession.observe("INITIAL_SESSION", "user-a");
    await JobSession.recheck();
    const first = JobSession.getSnapshot();
    expect(first.state).toBe("ready");
    expect(first.scope).toEqual({
      platform: "web",
      userId: "user-a",
      generation: 1,
    });
    expect(Object.isFrozen(first)).toBe(true);
    expect(JobSession.getSnapshot()).toBe(first);

    JobSession.observe("SIGNED_IN", "user-a");
    JobSession.observe("TOKEN_REFRESHED", "user-a");
    expect(JobSession.getSnapshot()).toBe(first);

    JobSession.beginTransition();
    expect(JobSession.isCurrent(first.scope!, first.revision)).toBe(false);
    JobSession.observe("SIGNED_IN", "user-a");
    await JobSession.recheck();
    const afterNewLogin = JobSession.getSnapshot();
    expect(afterNewLogin.state).toBe("ready");
    expect(afterNewLogin.scope?.generation).not.toBe(first.scope?.generation);

    JobSession.observe("SIGNED_OUT", undefined);
    expect(JobSession.getSnapshot().state).toBe("signedOut");
    expect(JobSession.getSnapshot().scope).toBeUndefined();
  });

  it("keeps suspended owner across failed recovery and resumes same scope after forced refresh", async () => {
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

    // Stale ticket from an earlier revision or generation is inert.
    JobSession.suspend({ scope: scopeA, revision: ready.revision });
    expect(JobSession.getSnapshot()).toBe(suspended);

    // Failed forced refresh cannot promote cached readResult or destroy scopeA.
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
    const recovered = JobSession.getSnapshot();
    expect(recovered).toMatchObject({ scope: scopeA, state: "ready" });
  });

  it("requires desktop online mode, matching raw owner, and retires scope on mainGeneration change", async () => {
    let mainSnap: DesktopSession = {
      kind: "session",
      owner: { userId: "user-a", generation: 1 },
      mode: "offline-cached",
      expiresAt: now + 60_000,
    };
    const callDesktopSession = vi.fn(async (req: { kind: string }) => {
      if (req.kind === "recover") {
        return mainSnap;
      }
      return mainSnap;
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
        return "desktop";
      },
      callDesktopSession,
    });

    JobSession.observe("SIGNED_IN", "user-a");
    await JobSession.recheck();
    const cachedSnap = JobSession.getSnapshot();
    expect(cachedSnap.state).toBe("suspended");
    expect(cachedSnap.scope).toEqual({
      platform: "desktop",
      userId: "user-a",
      generation: 1,
      mainGeneration: 1,
    });

    mainSnap = {
      kind: "session",
      owner: { userId: "user-a", generation: 1 },
      mode: "online",
      expiresAt: now + 60_000,
    };
    await JobSession.recheck();
    const ready1 = JobSession.getSnapshot();
    expect(ready1).toMatchObject({ scope: cachedSnap.scope, state: "ready" });

    mainSnap = {
      kind: "session",
      owner: { userId: "user-a", generation: 2 },
      mode: "online",
      expiresAt: now + 60_000,
    };
    await JobSession.recheck();
    const ready2 = JobSession.getSnapshot();
    expect(ready2.state).toBe("ready");
    expect(ready2.scope).toEqual({
      platform: "desktop",
      userId: "user-a",
      generation: 2,
      mainGeneration: 2,
    });
    expect(JobSession.isCurrent(ready1.scope!, ready1.revision)).toBe(false);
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

  it("bounds recovery to one 30 s timer while online with a consumer and avoids proactive refresh without one", async () => {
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

    // Without a subscribed consumer, an online event must not proactively refresh.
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

    // Going offline cancels recovery timers and suppresses retries.
    online = false;
    eventTarget.dispatchEvent(new Event("offline"));
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refreshMock).toHaveBeenCalledTimes(1);

    // Coming online retries immediately and then uses a single 30 s timer.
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

    // Subscribers still receive sign-out notifications without an app shell.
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
