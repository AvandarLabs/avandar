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
import {
  expectFailedPartIsNotCalledOffline,
  expectFailedSessionReadExplained,
  expectLockedStoreIsNotSignedOut,
  expectNoSignInLead,
  expectPersonHiddenOnEvent,
  expectSessionReadLeavesEventOrderAlone,
} from "./bootstrap.session.fixtures";
import {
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

  it("keeps the event order when a session read is ahead of it", async () => {
    await expectSessionReadLeavesEventOrderAlone(hostController);
  });

  it("does not offer a sign-in while the credential store is locked", async () => {
    await expectLockedStoreIsNotSignedOut(hostController);
  });

  it("does not blame the connection when the session part failed", async () => {
    await expectFailedPartIsNotCalledOffline(hostController);
  });

  it("signs out from the window and explains a missing answer", async () => {
    await expectSignOutFromWindow(hostController);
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
