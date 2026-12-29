/**
 * Interaction steps and scenario helpers for the desktop lifecycle tests in
 * `bootstrap.lifecycle.test.tsx`.
 */

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect } from "vitest";
import {
  makeDeferred,
  makeHostSnapshot,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import {
  emitHostEventInAct,
  settleSnapshotInAct,
  startDesktopInAct,
} from "./bootstrap.harness.fixtures";
import type {
  CloseReason,
  HostSnapshot,
} from "$/platform/ipc/contracts/HostContracts";
import type { Deferred, MockDesktopHost } from "./bootstrap.fixtures";

/** Delivers a host close confirmation request inside `act`. */
export async function emitCloseEventInAct(options: {
  hostController: MockDesktopHost;
  seq: number;
  id: number;
  reason: CloseReason;
}): Promise<void> {
  const { hostController, seq, id, reason } = options;
  await emitHostEventInAct({
    hostController,
    event: { seq, kind: "close", payload: { id, reason } },
  });
}

async function _settleReadySnapshot(options: {
  deferred: Deferred<HostSnapshot>;
  seq: number;
}): Promise<void> {
  await settleSnapshotInAct({
    deferred: options.deferred,
    snapshot: makeHostSnapshot({ seq: options.seq, parts: READY_HOST_PARTS }),
  });
}

async function _expectGappedAboutHeld(options: {
  hostController: MockDesktopHost;
  secondFreshSnap: Deferred<HostSnapshot>;
}): Promise<void> {
  const { hostController, secondFreshSnap } = options;
  // seq 4 missed; seq 5 is About -> held until resnapshot reaches >= 5.
  await act(async () => {
    hostController.emitHostEvent({
      seq: 5,
      kind: "menu",
      payload: { action: "about" },
    });
  });
  expect(screen.queryByRole("status")).not.toBeInTheDocument();

  await _settleReadySnapshot({ deferred: secondFreshSnap, seq: 5 });
  expect(await screen.findByRole("status")).toHaveTextContent("About Avandar");
}

/** Verifies gapped close and About events wait for a caught-up snapshot. */
export async function expectGappedLifecycleEventsHeld(
  hostController: MockDesktopHost,
): Promise<void> {
  const staleSnap = makeDeferred<HostSnapshot>();
  const freshSnap = makeDeferred<HostSnapshot>();
  const secondFreshSnap = makeDeferred<HostSnapshot>();
  let calls = 0;
  hostController.setSnapshotHandler(() => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve(
        makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
      );
    }
    if (calls === 2) {
      return staleSnap.promise;
    }
    return calls === 3 ? freshSnap.promise : secondFreshSnap.promise;
  });
  await startDesktopInAct();
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  // seq 2 missed; seq 3 is close -> held until resnapshot reaches >= 3.
  await emitCloseEventInAct({ hostController, seq: 3, id: 44, reason: "quit" });
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  await _settleReadySnapshot({ deferred: staleSnap, seq: 2 });
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  await _settleReadySnapshot({ deferred: freshSnap, seq: 3 });
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    expect(hostController.closeReplies).toEqual([{ id: 44, allow: false }]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  await _expectGappedAboutHeld({ hostController, secondFreshSnap });
}
