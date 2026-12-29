/**
 * Desktop session `unavailable` vs `signedOut` verification and recovery unit
 * tests for `JobSession`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type {
  BackgroundJobSessionRequest,
  DesktopSession,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

const USER_A_UUID = "11111111-1111-4111-8111-111111111111";

describe("JobSession desktop unavailable vs signedOut", () => {
  const now = 50_000;

  beforeEach(() => {
    JobSession.__resetForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    JobSession.__resetForTests();
  });

  const configureDesktop = (
    callDesktopSession: (
      request: Readonly<BackgroundJobSessionRequest>,
    ) => Promise<DesktopSession>,
  ): void => {
    JobSession.__configureForTests({
      now: () => {
        return now;
      },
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
  };

  it("suspends ready owner on unavailable inspect/recover and purges only on signedOut", async () => {
    const onlineSnap: DesktopSession = {
      kind: "session",
      owner: { userId: USER_A_UUID, generation: 1 },
      mode: "online",
      expiresAt: now + 60_000,
    };
    const cachedSnap: DesktopSession = {
      kind: "session",
      owner: { userId: USER_A_UUID, generation: 1 },
      mode: "offline-cached",
      expiresAt: now + 60_000,
    };
    let rawInspect: unknown = onlineSnap;
    let rawRecover: unknown = { kind: "unavailable" };

    configureDesktop(async (request) => {
      const raw = request.kind === "inspect" ? rawInspect : rawRecover;
      return BackgroundJobContracts.session.parseResponse(raw);
    });

    JobSession.observe("SIGNED_IN", USER_A_UUID);
    await JobSession.recheck();
    const ready = JobSession.getSnapshot();
    expect(ready.state).toBe("ready");
    const scopeA = ready.scope!;

    // Unavailable inspect suspends while keeping scopeA (never signedOut).
    rawInspect = { kind: "unavailable" };
    await JobSession.recheck();
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "suspended",
      scope: scopeA,
    });

    // Unavailable recover also stays suspended with scopeA preserved.
    rawInspect = cachedSnap;
    rawRecover = { kind: "unavailable" };
    await JobSession.recheck();
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "suspended",
      scope: scopeA,
    });

    // Online return recovers the same scope to ready.
    rawInspect = onlineSnap;
    rawRecover = onlineSnap;
    await JobSession.recheck();
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: scopeA,
    });

    // Only a true signedOut reply clears scope and commits signedOut.
    rawInspect = { kind: "signedOut" };
    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("signedOut");
    expect(JobSession.getSnapshot().scope).toBeUndefined();
  });

  it("keeps checking when unverified desktop inspect returns unavailable", async () => {
    configureDesktop(async () => {
      return BackgroundJobContracts.session.parseResponse({
        kind: "unavailable",
      });
    });

    JobSession.observe("SIGNED_IN", USER_A_UUID);
    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("checking");
    expect(JobSession.getSnapshot().scope).toBeUndefined();
  });
});
