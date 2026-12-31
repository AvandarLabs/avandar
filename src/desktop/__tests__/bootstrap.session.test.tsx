/**
 * Behavioral tests for the account session in the desktop window: whose content
 * is visible, and what a person reads when a session read or a sign-out fails.
 */

import { afterEach, beforeAll, beforeEach, describe, it, vi } from "vitest";
import { makeHostSnapshot, makeMockDesktopHost } from "./bootstrap.fixtures";
import {
  preloadDesktopUi,
  resetBootstrapHarness,
  tearDownBootstrapHarness,
} from "./bootstrap.harness.fixtures";
import { expectCauseKeptAfterFailedRetry } from "./bootstrap.partErrors.fixtures";
import {
  expectFailedPartIsNotCalledOffline,
  expectFailedSessionReadExplained,
  expectLockedStoreIsNotSignedOut,
  expectNoSignInLead,
  expectPersonHiddenOnEvent,
  expectSessionReadLeavesEventOrderAlone,
} from "./bootstrap.session.fixtures";
import {
  expectNoOfflineNoticeAfterFailedPart,
  expectOfflineNoticeKeptWhileRenewing,
  expectOnlineEventEndsUnansweredSignOut,
  expectOnlineReadEndsUnansweredSignOut,
  expectRejectedPersonForgotten,
  expectRepeatedOnlineReadKeepsUnansweredSignOut,
  expectSignedOutReadEndsUnansweredSignOut,
} from "./bootstrap.sessionOrder.fixtures";
import {
  expectRefusedSignOutExplainedAfterLateRead,
  expectRefusedSignOutOfRunningPartExplained,
  expectSignOutAppliedWithoutEvent,
  expectSignOutFromWindow,
  expectUnfinishedSignOutCompletedByRetry,
  expectUnfinishedSignOutWithoutRetry,
} from "./bootstrap.signOut.fixtures";

const mockHost = vi.hoisted(() => {
  return { invoke: vi.fn(), listen: vi.fn() };
});

vi.mock("@mantine/core/styles.css", () => {
  return {};
});
vi.mock("@/config/Theme/animationPresets.css", () => {
  return {};
});
vi.mock("../desktop.css", () => {
  return {};
});
vi.mock("@tauri-apps/api/core", () => {
  return {
    invoke: (...a: unknown[]) => {
      return mockHost.invoke(...a);
    },
  };
});
vi.mock("@tauri-apps/api/event", () => {
  return {
    listen: (...a: unknown[]) => {
      return mockHost.listen(...a);
    },
  };
});

const hostController = makeMockDesktopHost();

beforeAll(preloadDesktopUi, 15_000);

beforeEach(() => {
  resetBootstrapHarness({ hostController, mockHost });
});

afterEach(tearDownBootstrapHarness);

describe("desktop account session", () => {
  it.each(["signedOut", "rejected"] as const)(
    "hides the person when the %s event arrives and drops an older read",
    async (state) => {
      await expectPersonHiddenOnEvent({ hostController, state });
    },
  );

  it.each([
    { order: "the read comes after the event", isReadFirst: false },
    { order: "the read overtakes the event", isReadFirst: true },
  ])(
    "never names a rejected person after the next sign-in when $order",
    async ({ isReadFirst }) => {
      await expectRejectedPersonForgotten({ hostController, isReadFirst });
    },
  );

  it("says that the app is offline until a renewal succeeds", async () => {
    await expectOfflineNoticeKeptWhileRenewing(hostController);
  });

  it("does not blame the connection when a failed session part starts again", async () => {
    await expectNoOfflineNoticeAfterFailedPart(hostController);
  });

  it("keeps the event order when a session read is ahead of it", async () => {
    await expectSessionReadLeavesEventOrderAlone(hostController);
  });

  it("does not offer a sign-in while the credential store is locked", async () => {
    await expectLockedStoreIsNotSignedOut(hostController);
  });

  it("does not blame the connection when the session part failed", async () => {
    await expectFailedPartIsNotCalledOffline(hostController);
  });

  it("keeps the cause and adds a next step after a failed Retry", async () => {
    await expectCauseKeptAfterFailedRetry(hostController);
  });

  it("signs out on a second try after explaining a missing answer", async () => {
    await expectSignOutFromWindow(hostController);
  });

  it.each([
    { answer: "succeeds", isAnswered: true },
    { answer: "gets no answer", isAnswered: false },
  ])(
    "hides the person when a sign-out $answer and its event is lost",
    async ({ isAnswered }) => {
      await expectSignOutAppliedWithoutEvent({ hostController, isAnswered });
    },
  );

  it("forgets an unanswered sign-out when an online event follows", async () => {
    await expectOnlineEventEndsUnansweredSignOut(hostController);
  });

  it("forgets an unanswered sign-out when a read shows a renewed session", async () => {
    await expectOnlineReadEndsUnansweredSignOut(hostController);
  });

  it("keeps an unanswered sign-out while reads repeat the online state", async () => {
    await expectRepeatedOnlineReadKeepsUnansweredSignOut(hostController);
  });

  it("forgets an unanswered sign-out when a read says it worked", async () => {
    await expectSignedOutReadEndsUnansweredSignOut(hostController);
  });

  it("explains a refused sign-out of a running session part", async () => {
    await expectRefusedSignOutOfRunningPartExplained(hostController);
  });

  it("explains a refused sign-out when a read ends before the part fails", async () => {
    await expectRefusedSignOutExplainedAfterLateRead(hostController);
  });

  it("says that unlocking the store and Retry finish a refused sign-out", async () => {
    await expectUnfinishedSignOutCompletedByRetry(hostController);
  });

  it("names no Retry for a refused sign-out that a retry cannot finish", async () => {
    await expectUnfinishedSignOutWithoutRetry(hostController);
  });

  it.each([
    {
      reason: "the session part is starting",
      snapshot: makeHostSnapshot({ parts: { session: "starting" } }),
    },
    {
      reason: "this copy has no sign-in settings",
      snapshot: makeHostSnapshot({
        parts: { session: "failed" },
        partErrors: {
          session: {
            code: "session_not_configured",
            retryable: false,
            details: {},
          },
        },
      }),
    },
  ])("does not ask for a sign-in while $reason", async ({ snapshot }) => {
    await expectNoSignInLead({ hostController, snapshot });
  });

  it("explains a session read that keeps failing", async () => {
    await expectFailedSessionReadExplained(hostController);
  });
});
