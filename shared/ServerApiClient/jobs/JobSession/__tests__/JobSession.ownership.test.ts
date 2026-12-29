/**
 * Ownership and transition-fencing unit tests for `JobSession`: web/desktop
 * scope shapes, repeating same-session events, transition fencing against
 * outgoing refresh events, desktop `mainGeneration` retirement, and platform
 * host mismatch invalidation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

describe("JobSession ownership and transitions", () => {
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

  it("preserves scope on same-session repeats and retires on sign-out or new login", async () => {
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
      isDesktopHost: () => {
        return false;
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

  it("ignores outgoing TOKEN_REFRESHED, USER_UPDATED, and INITIAL_SESSION during transition", async () => {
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
      isDesktopHost: () => {
        return false;
      },
      readWebSession,
    });

    JobSession.observe("SIGNED_IN", "user-a");
    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("ready");

    JobSession.beginTransition();
    const duringTransition = JobSession.getSnapshot();
    expect(duringTransition.state).toBe("checking");
    expect(duringTransition.scope).toBeUndefined();

    // Outgoing background events cannot clear transition fencing or admit user A.
    JobSession.observe("TOKEN_REFRESHED", "user-a");
    JobSession.observe("USER_UPDATED", "user-a");
    JobSession.observe("INITIAL_SESSION", "user-a");
    JobSession.observe("INITIAL_SESSION", undefined);
    await JobSession.recheck();

    expect(JobSession.getSnapshot()).toBe(duringTransition);
    expect(readWebSession).toHaveBeenCalledTimes(1);

    // Explicit SIGNED_IN exits transition and mints a fresh generation.
    JobSession.observe("SIGNED_IN", "user-b");
    readWebSession.mockResolvedValueOnce({
      kind: "session",
      userId: "user-b",
      expiresAt: now + 60_000,
    });
    await JobSession.recheck();
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "web", userId: "user-b", generation: 2 },
    });
  });

  it("requires desktop online mode and retires scope on mainGeneration change", async () => {
    let mainSnap: DesktopSession = {
      kind: "session",
      owner: { userId: "user-a", generation: 1 },
      mode: "offline-cached",
      expiresAt: now + 60_000,
    };
    const callDesktopSession = vi.fn(async () => {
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
      isDesktopHost: () => {
        return true;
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

  it("retires a web scope when the desktop host signal arrives for the same user", async () => {
    let desktopHost = false;
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
      isOnline: () => {
        return online;
      },
      eventTarget,
      isDesktopHost: () => {
        return desktopHost;
      },
      waitForPlatform: async () => {
        return desktopHost ? "desktop" : "web";
      },
      readWebSession: async () => {
        return { kind: "session", userId: "user-a", expiresAt: now + 60_000 };
      },
      callDesktopSession: async () => {
        return {
          kind: "session",
          owner: { userId: "user-a", generation: 4 },
          mode: "online",
          expiresAt: now + 60_000,
        };
      },
    });

    JobSession.observe("SIGNED_IN", "user-a");
    await JobSession.recheck();
    const webSnap = JobSession.getSnapshot();
    expect(webSnap.scope).toEqual({
      platform: "web",
      userId: "user-a",
      generation: 1,
    });

    desktopHost = true;
    JobSession.observe("SIGNED_IN", "user-a");
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(JobSession.isCurrent(webSnap.scope!, webSnap.revision)).toBe(false);

    await JobSession.recheck();
    expect(JobSession.getSnapshot().scope).toEqual({
      platform: "desktop",
      userId: "user-a",
      generation: 2,
      mainGeneration: 4,
    });
  });
});
