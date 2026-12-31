/**
 * Scenario helpers for `bootstrap.test.tsx` and `bootstrap.session.test.tsx`
 * covering who is signed in: lost and late session events, and the order of
 * session reads.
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
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type {
  SessionSnapshot,
  SessionState,
} from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

const PERSON_NAME = "Zoë Example";
const PERSON = {
  person: "11111111-1111-4111-8111-111111111111",
  name: PERSON_NAME,
  lastCheck: 1_800_000_000_000,
};

/** The answer to a session read, with the person unless nobody is known. */
export function makeSessionSnapshot(options: {
  seq: number;
  state: SessionState;
}): SessionSnapshot {
  return options.state === "signedOut"
    ? { ...options }
    : { ...options, identity: PERSON };
}

/** Answers every later session read with this state. */
export function serveSession(options: {
  hostController: MockDesktopHost;
  seq: number;
  state: SessionState;
}): void {
  const { hostController, seq, state } = options;
  hostController.session.onRead = async () => {
    return makeSessionSnapshot({ seq, state });
  };
}

/** Delivers a `session` host event to the running app inside `act`. */
export async function emitSession(options: {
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

/** Boots a window that shows the person as signed in. */
export async function bootSignedIn(
  hostController: MockDesktopHost,
  state: SessionState = "online",
): Promise<void> {
  serveSession({ hostController, seq: 1, state });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
  });
  await waitFor(expectPersonShown);
}

/** The window names the person, and offers no sign-in. */
export function expectPersonShown(): void {
  expect(screen.getByText(`Signed in as ${PERSON_NAME}`)).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" }),
  ).toBeNull();
}

/** The person's name is nowhere in the window. */
export function expectPersonHidden(): void {
  expect(document.body).not.toHaveTextContent(PERSON_NAME);
}

/** The window asks for a sign-in, and has the button for it. */
export function expectSignInOffered(): void {
  expect(
    screen.getByRole("button", { name: "Continue in your browser" }),
  ).toBeVisible();
  expect(screen.getByText(/^Sign in to open your workspaces/)).toBeVisible();
}

/** Loses the event that reports `offlineKnown`; the next one shows the gap. */
export async function expectLostSessionEventRecovered(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController);
  expect(screen.queryByText(/cannot reach its server/i)).toBeNull();
  const hostCalls = hostController.snapshotCalls;
  const sessionCalls = hostController.session.readCount;
  serveSession({ hostController, seq: 3, state: "offlineKnown" });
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
  expectPersonShown();
  expect(hostController.snapshotCalls).toBeGreaterThan(hostCalls);
  expect(hostController.session.readCount).toBeGreaterThan(sessionCalls);
}

/** Hides the person on the event itself, while the session read still runs. */
export async function expectPersonHiddenOnEvent(options: {
  hostController: MockDesktopHost;
  state: "signedOut" | "rejected";
}): Promise<void> {
  const { hostController, state } = options;
  await bootSignedIn(hostController);
  const read = makeDeferred<SessionSnapshot>();
  hostController.session.onRead = () => {
    return read.promise;
  };
  await emitSession({ hostController, seq: 2, state: "refreshing" });
  expectPersonShown();
  await emitSession({ hostController, seq: 3, state });
  expectPersonHidden();
  expectSignInOffered();
  // This read began before the person was signed out.
  await act(async () => {
    read.resolve(makeSessionSnapshot({ seq: 2, state: "refreshing" }));
    await read.promise;
  });
  expectPersonHidden();
  if (state === "rejected") {
    expect(screen.getByText("Your session has ended")).toBeVisible();
  }
}

/** Applies events that a session read has already overtaken. */
export async function expectSessionReadLeavesEventOrderAlone(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController);
  serveSession({ hostController, seq: 5, state: "online" });
  await emitSession({ hostController, seq: 2, state: "refreshing" });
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
  await emitSession({ hostController, seq: 4, state: "offlineKnown" });
  expect(screen.queryByText(/cannot reach its server/i)).toBeNull();
  expect(hostController.snapshotCalls).toBe(hostCalls);
}

/** Makes the next retry open the store and read the signed-in person. */
function _unlockStoreOnRetry(hostController: MockDesktopHost): void {
  hostController.setRetryHandler(async () => {
    serveSession({ hostController, seq: 4, state: "online" });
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

  _unlockStoreOnRetry(hostController);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(expectPersonShown);
  expect(screen.queryByRole("alert")).toBeNull();
}

/** Asks for a sign-in only while the window also offers one. */
export async function expectNoSignInLead(options: {
  hostController: MockDesktopHost;
  snapshot: HostSnapshot;
}): Promise<void> {
  const { hostController, snapshot } = options;
  serveSession({ hostController, seq: 1, state: "signedOut" });
  await bootDesktopWithSnapshot({ hostController, snapshot });
  await waitFor(() => {
    expect(
      screen.getByText("Check local desktop readiness below."),
    ).toBeVisible();
  });
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" }),
  ).toBeNull();
}

/** Blames the failed part, not the connection, and still knows the person. */
export async function expectFailedPartIsNotCalledOffline(
  hostController: MockDesktopHost,
): Promise<void> {
  serveSession({ hostController, seq: 1, state: "offlineKnown" });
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
  expectPersonShown();
  expect(screen.getByRole("alert")).toHaveTextContent(/free disk space/i);
  expect(screen.queryByText(/cannot reach its server/i)).toBeNull();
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
  serveSession({ hostController, seq: 1, state: "online" });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(expectPersonShown);
  expect(screen.queryByRole("alert")).toBeNull();
}
