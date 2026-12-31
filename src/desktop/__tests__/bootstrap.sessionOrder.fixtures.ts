/**
 * Scenario helpers for `bootstrap.session.test.tsx` covering what stays visible
 * of an earlier session state once events and reads report the next one.
 */

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import {
  makeDeferred,
  makeHostSnapshot,
  makeSinglePartState,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import {
  bootDesktopWithSnapshot,
  emitPartsEventInAct,
} from "./bootstrap.harness.fixtures";
import {
  bootSignedIn,
  emitSession,
  expectPersonHidden,
  expectPersonShown,
  expectSignInOffered,
  serveSession,
} from "./bootstrap.session.fixtures";
import type {
  SessionSnapshot,
  SessionState,
} from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

const OFFLINE_TEXT = /cannot reach its server/i;

/** Serves a state and then delivers the event that reports it. */
async function _changeSession(options: {
  hostController: MockDesktopHost;
  seq: number;
  state: SessionState;
}): Promise<void> {
  serveSession(options);
  await emitSession(options);
}

/** Never names the rejected person when somebody signs in after them. */
export async function expectRejectedPersonForgotten(options: {
  hostController: MockDesktopHost;
  isReadFirst: boolean;
}): Promise<void> {
  const { hostController, isReadFirst } = options;
  await bootSignedIn(hostController);
  if (isReadFirst) {
    // The read for this event already answers with what follows it.
    serveSession({ hostController, seq: 4, state: "rejected" });
    await emitSession({ hostController, seq: 2, state: "refreshing" });
    expectSignInOffered();
    await emitSession({ hostController, seq: 3, state: "rejected" });
  } else {
    await _changeSession({ hostController, seq: 4, state: "rejected" });
  }
  expectSignInOffered();
  const nextRead = makeDeferred<SessionSnapshot>();
  hostController.session.onRead = () => {
    return nextRead.promise;
  };
  await emitSession({ hostController, seq: 5, state: "online" });
  expect(screen.getByText("You are signed in")).toBeVisible();
  expectPersonHidden();
}

/** Says that the app is offline until a renewal has reached the server. */
export async function expectOfflineNoticeKeptWhileRenewing(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController, "offlineKnown");
  expect(screen.getByText(OFFLINE_TEXT)).toBeVisible();
  await _changeSession({ hostController, seq: 2, state: "refreshing" });
  expect(screen.getByText(OFFLINE_TEXT)).toBeVisible();
  await _changeSession({ hostController, seq: 3, state: "online" });
  expect(screen.queryByText(OFFLINE_TEXT)).toBeNull();
  await _changeSession({ hostController, seq: 4, state: "refreshing" });
  expect(screen.queryByText(OFFLINE_TEXT)).toBeNull();
  expectPersonShown();
}

/** Blames no connection while the part starts again after another failure. */
export async function expectNoOfflineNoticeAfterFailedPart(
  hostController: MockDesktopHost,
): Promise<void> {
  serveSession({ hostController, seq: 1, state: "offlineKnown" });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: { session: "failed" },
      partErrors: {
        session: { code: "profile_in_use", retryable: true, details: {} },
      },
    }),
  });
  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: makeSinglePartState({ part: "session", state: "starting" }),
  });
  expect(screen.queryByText(OFFLINE_TEXT)).toBeNull();
  await _changeSession({ hostController, seq: 3, state: "refreshing" });
  await emitPartsEventInAct({
    hostController,
    seq: 4,
    parts: READY_HOST_PARTS,
  });
  expect(screen.queryByText(OFFLINE_TEXT)).toBeNull();
  expectPersonShown();
}

async function _signOutWithoutAnswer(
  hostController: MockDesktopHost,
): Promise<void> {
  hostController.session.onSignOut = async () => {
    throw new Error("MARKER transport failure");
  };
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not confirm that you are signed out",
    );
  });
}

async function _expectLockedStoreBlamesNoSignOut(options: {
  hostController: MockDesktopHost;
  seq: number;
}): Promise<void> {
  await _changeSession({ ...options, state: "storeLocked" });
  expectPersonHidden();
  expect(screen.queryByText("Could not finish signing you out")).toBeNull();
}

/** Drops an unanswered sign-out once the server confirms the session. */
export async function expectOnlineEventEndsUnansweredSignOut(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController);
  await _signOutWithoutAnswer(hostController);
  await _changeSession({ hostController, seq: 2, state: "refreshing" });
  expect(screen.getByRole("alert")).toBeVisible();
  await _changeSession({ hostController, seq: 3, state: "online" });
  expect(screen.queryByRole("alert")).toBeNull();
  await _expectLockedStoreBlamesNoSignOut({ hostController, seq: 4 });
}

/** Loses the event before this one, so that only a read reports the state. */
async function _changeSessionWithoutEvent(options: {
  hostController: MockDesktopHost;
  seq: number;
  state: SessionState;
}): Promise<void> {
  const { hostController, seq } = options;
  hostController.setSnapshotHandler(async () => {
    return makeHostSnapshot({ seq, parts: READY_HOST_PARTS });
  });
  serveSession(options);
  const reads = hostController.session.readCount;
  await emitPartsEventInAct({ hostController, seq, parts: READY_HOST_PARTS });
  await waitFor(() => {
    expect(hostController.session.readCount).toBeGreaterThan(reads);
  });
}

/** Drops an unanswered sign-out once a read shows a renewed session. */
export async function expectOnlineReadEndsUnansweredSignOut(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController);
  await _signOutWithoutAnswer(hostController);
  await _changeSession({ hostController, seq: 2, state: "refreshing" });
  await _changeSessionWithoutEvent({ hostController, seq: 4, state: "online" });
  expectPersonShown();
  expect(screen.queryByRole("alert")).toBeNull();
  await _expectLockedStoreBlamesNoSignOut({ hostController, seq: 5 });
}

/** Keeps an unanswered sign-out while reads only repeat the known state. */
export async function expectRepeatedOnlineReadKeepsUnansweredSignOut(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController);
  await _signOutWithoutAnswer(hostController);
  await _changeSessionWithoutEvent({ hostController, seq: 3, state: "online" });
  expectPersonShown();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Could not confirm that you are signed out",
  );
}

/** Drops an unanswered sign-out when only a read says that it worked. */
export async function expectSignedOutReadEndsUnansweredSignOut(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController);
  await _signOutWithoutAnswer(hostController);
  await _changeSessionWithoutEvent({
    hostController,
    seq: 3,
    state: "signedOut",
  });
  expectSignInOffered();
  await _expectLockedStoreBlamesNoSignOut({ hostController, seq: 4 });
}
