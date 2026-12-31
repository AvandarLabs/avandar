/**
 * Regression tests for desktop retryability races, per-part in-flight retry
 * guards, cross-part and gap-resnapshot retry-state retention, and internal
 * diagnostic escalation and ring-buffer bounds.
 */

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { DesktopDiagnostics } from "../DesktopDiagnostics";
import { expectNoVisibleErrorCodes } from "./bootstrap.copy.fixtures";
import {
  READY_HOST_PARTS,
  makeDeferred,
  makeHostSnapshot,
  makeMockDesktopHost,
  makeNonRetryablePartError,
  makeRetryablePartError,
} from "./bootstrap.fixtures";
import {
  preloadDesktopUi,
  resetBootstrapHarness,
  tearDownBootstrapHarness,
  startDesktopInAct,
  makeSingleFailureSnapshot,
  emitHostEventInAct,
} from "./bootstrap.harness.fixtures";
import {
  expectHiddenRetryAcrossCrossPartAndGap,
  expectLostRetryEventReconcilesNonRetryable,
  expectLostRetryEventReconcilesReady,
  expectNewerEventBeatsSlowRetrySnapshot,
  expectRecoveryResetsToFirstFailureCopy,
  expectRepeatedFailureAfterAck,
  expectRepeatedFailureBeforeAck,
  expectStartingThenFailedShowsFollowUpCopy,
  expectUnconfirmedRetryUsesCheckStatus,
} from "./bootstrap.races.fixtures";
import {
  expectChangedDetailsRetryFailureReconciles,
  expectChangedDetailsPreRetrySnapshotDoesNotBlockHealthyRejection,
  expectChangedDetailsPreRetrySnapshotKeepsCheckStatus,
  expectNotRetryableHealthyPartReconciles,
  expectOvertakenPostAckSnapshotConfirmsFollowUpCopy,
} from "./bootstrap.races.ordering.fixtures";
import {
  expectOverlappingRetriesReconcileLostResult,
  expectPreRetryGapSnapshotDoesNotMaskLostRetry,
  expectStaleThenAdvancingPostAckSnapshot,
} from "./bootstrap.races.overlap.fixtures";
import {
  expectBackgroundChangeRequiresRetrySnapshot,
  expectStartingBeforeAckKeepsCheckStatus,
  expectStartingBeforeAckReconcilesLostCompletion,
} from "./bootstrap.races.starting.fixtures";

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
  DesktopDiagnostics.reset();
});

afterEach(tearDownBootstrapHarness);

describe("desktop retryability races and diagnostic integrity", () => {
  it("reconciles one lost completion after Starting arrives before retry ACK", async () => {
    await expectStartingBeforeAckReconcilesLostCompletion(hostController);
  });
  it("offers Check status without polling when Starting remains unconfirmed after ACK", async () => {
    await expectStartingBeforeAckKeepsCheckStatus(hostController);
  });
  it("applies non-retryable rejection even when menu or close arrives mid-retry", async () => {
    const pendingRetry = makeDeferred<undefined>();
    hostController.setSnapshotHandler(async () => {
      return makeSingleFailureSnapshot({
        part: "query",
        error: makeRetryablePartError(),
      });
    });
    hostController.setRetryHandler(() => {
      return pendingRetry.promise;
    });
    await startDesktopInAct();
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(hostController.retried).toEqual(["query"]);
    });

    await act(async () => {
      hostController.emitHostEvent({
        seq: 2,
        kind: "menu",
        payload: { action: "about" },
      });
      hostController.emitHostEvent({
        seq: 3,
        kind: "close",
        payload: { id: 7, reason: "window" },
      });
    });
    await act(async () => {
      pendingRetry.reject({
        code: "part_not_retryable",
        retryable: false,
        details: { is_failed: true },
      });
    });

    await waitFor(() => {
      expect(DesktopDiagnostics.getSnapshot().parts.query).toBe(
        "part_not_retryable",
      );
    });
    const closeDialog = screen.getByRole("alertdialog");
    fireEvent.click(within(closeDialog).getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("retains hidden Retry across cross-part events and unrelated-gap resnapshots", async () => {
    await expectHiddenRetryAcrossCrossPartAndGap(hostController);
  });

  it("ignores rapid double clicks on Retry while a part retry is in flight", async () => {
    const pendingRetry = makeDeferred<undefined>();
    hostController.setSnapshotHandler(async () => {
      return makeSingleFailureSnapshot({
        part: "session",
        error: makeRetryablePartError(),
      });
    });
    hostController.setRetryHandler(() => {
      return pendingRetry.promise;
    });
    await startDesktopInAct();
    const retryButton = await screen.findByRole("button", { name: "Retry" });
    await act(async () => {
      retryButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      retryButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await waitFor(() => {
      expect(hostController.retried).toEqual(["session"]);
    });
    await act(async () => {
      pendingRetry.resolve(undefined);
      await pendingRetry.promise;
    });
    expect(hostController.retried).toEqual(["session"]);
  });

  it("records retryable-to-manual escalation and enforces 128-entry diagnostic cap", () => {
    const retryableSnap = makeHostSnapshot({
      seq: 1,
      parts: { ...READY_HOST_PARTS, query: "failed" },
      partErrors: { query: makeRetryablePartError() },
    });
    const manualSnap = makeHostSnapshot({
      seq: 2,
      parts: { ...READY_HOST_PARTS, query: "failed" },
      partErrors: { query: makeNonRetryablePartError() },
    });
    DesktopDiagnostics.syncPartsFromSnapshot(retryableSnap);
    DesktopDiagnostics.recordPartRetry({
      part: "query",
      code: "part_not_retryable",
      retryable: false,
    });
    // Unchanged snapshot must not duplicate part entry or clobber retry code.
    DesktopDiagnostics.syncPartsFromSnapshot(retryableSnap);
    expect(DesktopDiagnostics.getSnapshot().parts.query).toBe(
      "part_not_retryable",
    );
    DesktopDiagnostics.syncPartsFromSnapshot(manualSnap);

    const escalated = DesktopDiagnostics.getSnapshot().entries.filter(
      (entry) => {
        return entry.scope === "part" && entry.part === "query";
      },
    );
    expect(escalated).toEqual([
      { scope: "part", part: "query", code: "internal_error", retryable: true },
      {
        scope: "part",
        part: "query",
        code: "internal_error",
        retryable: false,
      },
    ]);

    DesktopDiagnostics.reset();
    Array.from({ length: 135 }).forEach((_, index) => {
      DesktopDiagnostics.recordPartRetry({
        part: index % 2 === 0 ? "query" : "database",
        code: index === 134 ? "part_not_retryable" : "retry_failed",
        retryable: index !== 134,
      });
    });
    const snapshot = DesktopDiagnostics.getSnapshot();
    expect(snapshot.entries).toHaveLength(128);
    expect(snapshot.entries[snapshot.entries.length - 1]).toEqual({
      scope: "retry",
      part: "query",
      code: "part_not_retryable",
      retryable: false,
    });
  });

  it("shows follow-up retry-failed copy without visible codes after a transient retry error", async () => {
    hostController.setSnapshotHandler(async () => {
      return makeSingleFailureSnapshot({
        part: "database",
        error: makeRetryablePartError(),
      });
    });
    hostController.setRetryHandler(async () => {
      throw new Error("MARKER_TRANSIENT_RETRY");
    });
    await startDesktopInAct();
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Local storage still could not open on the last attempt/i,
      );
    });
    expectNoVisibleErrorCodes(screen.getByRole("alert"));
    expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
  });

  it("shows neutral close-reply failure copy and clears it immediately on retry", async () => {
    const secondAttempt = makeDeferred<undefined>();
    let calls = 0;
    hostController.setSnapshotHandler(async () => {
      return makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS });
    });
    hostController.setCloseReplyHandler(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new Error("MARKER_CLOSE_ERR_42"))
        : secondAttempt.promise;
    });
    await startDesktopInAct();
    await waitFor(() => {
      expect(screen.getByRole("main")).toBeInTheDocument();
    });

    await emitHostEventInAct({
      hostController,
      event: {
        seq: 2,
        kind: "close",
        payload: { id: 12, reason: "restart" },
      },
    });
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));

    const inlineAlert = await within(dialog).findByRole("alert");
    expectNoVisibleErrorCodes(inlineAlert);
    expect(inlineAlert.textContent).not.toContain("MARKER_CLOSE_ERR_42");
    expect(inlineAlert).toHaveTextContent(
      /Could not confirm your choice with Avandar Desktop/i,
    );
    expect(JSON.stringify(DesktopDiagnostics.getSnapshot())).not.toContain(
      "MARKER_CLOSE_ERR_42",
    );
    expect(
      DesktopDiagnostics.getSnapshot().entries.some((entry) => {
        return entry.scope === "close" && entry.code === "host_unavailable";
      }),
    ).toBe(true);

    // Retrying Stay clears the previous inline error before settlement.
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(within(dialog).queryByRole("alert")).toBeNull();
    });
    await act(async () => {
      secondAttempt.resolve(undefined);
      await secondAttempt.promise;
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("shows follow-up failure copy when identical retryable failure arrives after ack", async () => {
    await expectRepeatedFailureAfterAck(hostController);
  });

  it("shows follow-up failure copy without extra snapshot when event arrives before ack", async () => {
    await expectRepeatedFailureBeforeAck(hostController);
  });

  it("keeps follow-up failure copy across starting then failed retry events", async () => {
    await expectStartingThenFailedShowsFollowUpCopy(hostController);
  });

  it("resets to first-failure copy after recovery and a later unrelated failure", async () => {
    await expectRecoveryResetsToFirstFailureCopy(hostController);
  });

  it("clears the alert via follow-up snapshot when a retry event is lost and part is ready", async () => {
    await expectLostRetryEventReconcilesReady(hostController);
  });

  it("switches to manual copy via follow-up snapshot when a lost retry becomes non-retryable", async () => {
    await expectLostRetryEventReconcilesNonRetryable(hostController);
  });

  it("reconciles healthy state on part_not_retryable with is_failed false instead of showing manual steps", async () => {
    await expectNotRetryableHealthyPartReconciles(hostController);
  });

  it("preserves newer ready parts events when a slower retry snapshot resolves stale", async () => {
    await expectNewerEventBeatsSlowRetrySnapshot(hostController);
  });

  it("shows Check status without re-retrying when a retry outcome cannot be confirmed", async () => {
    await expectUnconfirmedRetryUsesCheckStatus(hostController);
  });

  it("reconciles lost overlapping retry results via post-ack snapshots without clearing Check status on unrelated events", async () => {
    await expectOverlappingRetriesReconcileLostResult(hostController);
  });

  it("runs a post-ack snapshot after a pre-retry gap snapshot resolves stale so a lost retry is not masked", async () => {
    await expectPreRetryGapSnapshotDoesNotMaskLostRetry(hostController);
  });

  it("keeps Check status on a non-advancing post-ack snapshot until an advancing refresh confirms retryable failure", async () => {
    await expectStaleThenAdvancingPostAckSnapshot(hostController);
  });

  it("keeps Check status when a pre-retry snapshot with changed error details precedes a failing post-ack refresh", async () => {
    await expectChangedDetailsPreRetrySnapshotKeepsCheckStatus(hostController);
  });

  it("reconciles healthy state on is_failed false after a pre-retry snapshot with changed error details", async () => {
    await expectChangedDetailsPreRetrySnapshotDoesNotBlockHealthyRejection(
      hostController,
    );
  });
  it("reconciles a rejected retry after a changed pre-retry snapshot", async () => {
    await expectChangedDetailsRetryFailureReconciles(hostController);
  });

  it("reads one snapshot for a lost retry result after a background error change", async () => {
    await expectBackgroundChangeRequiresRetrySnapshot(hostController);
  });

  it("confirms follow-up failure copy when a post-ack snapshot is overtaken by a newer unrelated parts event", async () => {
    await expectOvertakenPostAckSnapshotConfirmsFollowUpCopy(hostController);
  });
});
