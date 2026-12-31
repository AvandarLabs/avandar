/**
 * Scenario helpers for `bootstrap.test.tsx` and `bootstrap.session.test.tsx`
 * covering who is signed in: lost and late session events, the order of session
 * reads, and sign-out.
 */

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import {
  makeDeferred,
  makeHostSnapshot,
  makeSinglePartState,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import {
  bootDesktopWithSnapshot,
  emitHostEventInAct,
  emitPartsEventInAct,
} from "./bootstrap.harness.fixtures";
import type {
  SessionSnapshot,
  SessionState,
} from "$/platform/ipc/contracts/SessionContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

const PERSON_NAME = "Zoë Example";
const PERSON = {
  person: "11111111-1111-4111-8111-111111111111",
  name: PERSON_NAME,
  lastCheck: 1_800_000_000_000,
};

function _makeSessionSnapshot(options: {
  seq: number;
  state: SessionState;
}): SessionSnapshot {
  return options.state === "signedOut"
    ? { ...options }
    : { ...options, identity: PERSON };
}

function _serveSession(options: {
  hostController: MockDesktopHost;
  seq: number;
  state: SessionState;
}): void {
  const { hostController, seq, state } = options;
  hostController.session.onRead = async () => {
    return _makeSessionSnapshot({ seq, state });
  };
}

async function _emitSession(options: {
  hostController: MockDesktopHost;
  seq: number;
  state: SessionState;
}): Promise<void> {
  const { hostController, seq, state } = options;
  await emitHostEventInAct({
    hostController,
    event: { seq, kind: "session", payload: { state } },
  });
}

async function _bootSignedIn(
  hostController: MockDesktopHost,
  state: SessionState = "online",
): Promise<void> {
  _serveSession({ hostController, seq: 1, state });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
  });
  await waitFor(_expectPersonShown);
}

function _expectPersonShown(): void {
  expect(screen.getByText(`Signed in as ${PERSON_NAME}`)).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" }),
  ).toBeNull();
}

function _expectPersonHidden(): void {
  expect(document.body).not.toHaveTextContent(PERSON_NAME);
}

function _expectSignInOffered(): void {
  expect(
    screen.getByRole("button", { name: "Continue in your browser" }),
  ).toBeVisible();
}

/** Loses the event that reports `offlineKnown`; the next one shows the gap. */
export async function expectLostSessionEventRecovered(
  hostController: MockDesktopHost,
): Promise<void> {
  await _bootSignedIn(hostController);
  expect(screen.queryByText(/cannot reach its server/i)).toBeNull();
  const hostCalls = hostController.snapshotCalls;
  const sessionCalls = hostController.session.readCount;
  _serveSession({ hostController, seq: 3, state: "offlineKnown" });
  hostController.setSnapshotHandler(async () => {
    return makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS });
  });
  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: READY_HOST_PARTS,
  });
  await waitFor(() => {
    expect(screen.getByText(/cannot reach its server/i)).toBeVisible();
  });
  _expectPersonShown();
  expect(hostController.snapshotCalls).toBeGreaterThan(hostCalls);
  expect(hostController.session.readCount).toBeGreaterThan(sessionCalls);
}

/** Hides the person on the event itself, while the session read still runs. */
export async function expectPersonHiddenOnEvent(options: {
  hostController: MockDesktopHost;
  state: "signedOut" | "rejected";
}): Promise<void> {
  const { hostController, state } = options;
  await _bootSignedIn(hostController);
  const read = makeDeferred<SessionSnapshot>();
  hostController.session.onRead = () => {
    return read.promise;
  };
  await _emitSession({ hostController, seq: 2, state: "refreshing" });
  _expectPersonShown();
  await _emitSession({ hostController, seq: 3, state });
  _expectPersonHidden();
  _expectSignInOffered();
  // This read began before the person was signed out.
  await act(async () => {
    read.resolve(_makeSessionSnapshot({ seq: 2, state: "refreshing" }));
    await read.promise;
  });
  _expectPersonHidden();
  if (state === "rejected") {
    expect(screen.getByText("Your session has ended")).toBeVisible();
  }
}

/** Applies events that a session read has already overtaken. */
export async function expectSessionReadLeavesEventOrderAlone(
  hostController: MockDesktopHost,
): Promise<void> {
  await _bootSignedIn(hostController);
  _serveSession({ hostController, seq: 5, state: "online" });
  await _emitSession({ hostController, seq: 2, state: "refreshing" });
  const hostCalls = hostController.snapshotCalls;
  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: makeSinglePartState({
      part: "database",
      state: "failed",
      fallback: "ready",
    }),
  });
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Could not open local storage",
  );
  // The read is newer than this event, so its state stays.
  await _emitSession({ hostController, seq: 4, state: "offlineKnown" });
  expect(screen.queryByText(/cannot reach its server/i)).toBeNull();
  expect(hostController.snapshotCalls).toBe(hostCalls);
}

/** Never offers a sign-in while nobody knows whether a person is signed in. */
export async function expectLockedStoreIsNotSignedOut(
  hostController: MockDesktopHost,
): Promise<void> {
  hostController.session.onRead = async () => {
    return { seq: 1, state: "storeLocked" };
  };
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: { session: "failed" },
      partErrors: {
        session: {
          code: "credential_store_locked",
          retryable: true,
          details: {},
        },
      },
    }),
  });
  expect(screen.getByRole("alert")).toHaveTextContent(/unlock it/i);
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" }),
  ).toBeNull();

  hostController.setRetryHandler(async () => {
    _serveSession({ hostController, seq: 4, state: "online" });
    hostController.emitHostEvent({
      seq: 2,
      kind: "parts",
      payload: { ...READY_HOST_PARTS, session: "starting" },
    });
    hostController.emitHostEvent({
      seq: 3,
      kind: "session",
      payload: { state: "online" },
    });
    hostController.emitHostEvent({
      seq: 4,
      kind: "parts",
      payload: READY_HOST_PARTS,
    });
    return undefined;
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(_expectPersonShown);
  expect(screen.queryByRole("alert")).toBeNull();
}

/** Blames the failed part, not the connection, and still knows the person. */
export async function expectFailedPartIsNotCalledOffline(
  hostController: MockDesktopHost,
): Promise<void> {
  _serveSession({ hostController, seq: 1, state: "offlineKnown" });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: { session: "failed" },
      partErrors: {
        session: { code: "insufficient_space", retryable: true, details: {} },
      },
    }),
  });
  _expectPersonShown();
  expect(screen.getByRole("alert")).toHaveTextContent(/free disk space/i);
  expect(screen.queryByText(/cannot reach its server/i)).toBeNull();
}

/** Signs out from the window, and explains an answer that never came. */
export async function expectSignOutFromWindow(
  hostController: MockDesktopHost,
): Promise<void> {
  await _bootSignedIn(hostController, "offlineKnown");
  hostController.session.onSignOut = async () => {
    throw new Error("MARKER transport failure");
  };
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not confirm that you are signed out",
    );
  });
  expect(document.body).not.toHaveTextContent("MARKER");

  hostController.session.onSignOut = async () => {
    _serveSession({ hostController, seq: 2, state: "signedOut" });
    hostController.emitHostEvent({
      seq: 2,
      kind: "session",
      payload: { state: "signedOut" },
    });
    return undefined;
  };
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(_expectSignInOffered);
  _expectPersonHidden();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(hostController.session.signOutCount).toBe(2);
}

/** Explains a session read that keeps failing, and reads again on Retry. */
export async function expectFailedSessionReadExplained(
  hostController: MockDesktopHost,
): Promise<void> {
  hostController.session.onRead = async () => {
    return { seq: 1, state: "online", accessToken: "MARKER" };
  };
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
  });
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not check whether you are signed in",
    );
  });
  expect(document.body).not.toHaveTextContent("MARKER");
  _serveSession({ hostController, seq: 1, state: "online" });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(_expectPersonShown);
  expect(screen.queryByRole("alert")).toBeNull();
}
