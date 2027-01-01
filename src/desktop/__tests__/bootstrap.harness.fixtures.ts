/**
 * Shared setup, teardown, and interaction steps for the desktop bootstrap
 * test files. Each test file still declares its own `vi.mock` calls.
 */

import { act, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop, stopDesktop } from "../bootstrap";
import { getExpectedFailureCopyForPart } from "./bootstrap.copy.fixtures";
import {
  makeHostSnapshot,
  makeNonRetryablePartError,
  makeRetryablePartError,
  makeSinglePartState,
  makeZeroWebServiceCounters,
  resetDesktopDom,
} from "./bootstrap.fixtures";
import type {
  HostError,
  HostEvent,
  HostPartErrors,
  HostParts,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type {
  Deferred,
  MockDesktopHost,
  WebServiceCounters,
} from "./bootstrap.fixtures";
import type { Mock } from "vitest";

/** Controls a gap or buffering scenario uses to drive one desktop boot. */
export type BootstrapScenarioControls = {
  hostController: MockDesktopHost;
  startDesktop: () => Promise<void>;
  emitParts: (params: { seq: number; parts: HostParts }) => Promise<void>;
};

/** Loads the lazily imported desktop UI so the first test does not wait. */
export async function preloadDesktopUi(): Promise<void> {
  await Promise.all([
    import("../DesktopAppFrame"),
    import("../DesktopStart"),
    import("../DesktopHandshakeRecovery"),
  ]);
}

/** Resets the host, counters, and DOM, then routes Tauri mocks to the host. */
export function resetBootstrapHarness(options: {
  hostController: MockDesktopHost;
  mockHost: { invoke: Mock; listen: Mock };
  webCounts?: WebServiceCounters;
}): void {
  const { hostController, mockHost, webCounts } = options;
  hostController.reset();
  if (webCounts) {
    Object.assign(webCounts, makeZeroWebServiceCounters());
  }
  resetDesktopDom();
  mockHost.invoke.mockImplementation((cmd: string, payload?: unknown) => {
    return hostController.invokeMock(cmd, payload);
  });
  mockHost.listen.mockImplementation(
    (channel: string, cb: (event: { payload: unknown }) => void) => {
      return hostController.listenMock(channel, cb);
    },
  );
}

/** Stops the desktop app and restores the English locale and empty DOM. */
export async function tearDownBootstrapHarness(): Promise<void> {
  await act(async () => {
    stopDesktop();
  });
  await activateLocale("en");
  resetDesktopDom();
}

/** Runs `startDesktop` inside `act`, optionally serving a fixed snapshot. */
export async function startDesktopInAct(options?: {
  hostController: MockDesktopHost;
  snapshot: HostSnapshot;
}): Promise<void> {
  if (options) {
    options.hostController.setSnapshotHandler(async () => {
      return options.snapshot;
    });
  }
  await act(async () => {
    await startDesktop();
  });
}

/** Serves `snapshot` and boots the desktop app until `<main>` renders. */
export async function bootDesktopWithSnapshot(options: {
  hostController: MockDesktopHost;
  snapshot: HostSnapshot;
}): Promise<void> {
  await startDesktopInAct(options);
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
}

/** Builds a snapshot where only `part` failed and the others are ready. */
export function makeSingleFailureSnapshot(options: {
  part: Part;
  error?: HostError;
}): HostSnapshot {
  const { part, error } = options;
  return makeHostSnapshot({
    seq: 1,
    parts: makeSinglePartState({ part, state: "failed", fallback: "ready" }),
    partErrors: error ? { [part]: error } : undefined,
  });
}

/** Finds the rendered alert whose text holds the failure title of `part`. */
export function findAlertForPart(part: Part): HTMLElement {
  const title = getExpectedFailureCopyForPart(part);
  const found = screen.getAllByRole("alert").find((el) => {
    return el.textContent?.includes(title);
  });
  if (!found) {
    throw new Error(`Expected alert for part ${part}`);
  }
  return found;
}

/** Delivers one host event to the running desktop app inside `act`. */
export async function emitHostEventInAct(options: {
  hostController: MockDesktopHost;
  event: HostEvent;
}): Promise<void> {
  await act(async () => {
    options.hostController.emitHostEvent(options.event);
  });
}

/** Delivers a `parts` host event to the running desktop app inside `act`. */
export async function emitPartsEventInAct(options: {
  hostController: MockDesktopHost;
  seq: number;
  parts: HostParts;
  partErrors?: HostPartErrors;
}): Promise<void> {
  const { hostController, seq, parts, partErrors } = options;
  const payload = partErrors ? { ...parts, partErrors } : parts;
  await emitHostEventInAct({
    hostController,
    event: { seq, kind: "parts", payload },
  });
}

/** Builds a snapshot where `part` failed and the others are inactive. */
export function makeStartupFailureSnapshot(options: {
  part: Part;
  retryable?: boolean;
}): HostSnapshot {
  const { part, retryable } = options;
  const parts = makeSinglePartState({ part, state: "failed" });
  const partErrors: HostPartErrors | undefined =
    retryable === undefined
      ? undefined
      : {
          [part]: retryable
            ? makeRetryablePartError()
            : makeNonRetryablePartError(),
        };
  return makeHostSnapshot({ seq: 1, parts, partErrors });
}

/** Resolves a held snapshot inside `act` and waits for it to settle. */
export async function settleSnapshotInAct(options: {
  deferred: Deferred<HostSnapshot>;
  snapshot: HostSnapshot;
}): Promise<void> {
  await act(async () => {
    options.deferred.resolve(options.snapshot);
    await options.deferred.promise;
  });
}
