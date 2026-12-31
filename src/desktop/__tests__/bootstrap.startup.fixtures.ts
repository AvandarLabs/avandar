/**
 * Scenario helpers for `bootstrap.test.tsx` covering desktop startup
 * ordering and RTL preservation across a handshake retry.
 */

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { SessionContracts } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import { isDesktop } from "$/platform/isDesktop";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop } from "../bootstrap";
import { DesktopDiagnostics } from "../DesktopDiagnostics";
import { expectNoVisibleErrorCodes } from "./bootstrap.copy.fixtures";
import {
  makeDeferred,
  makeHostSnapshot,
  makeSinglePartState,
} from "./bootstrap.fixtures";
import { settleSnapshotInAct } from "./bootstrap.harness.fixtures";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

/** Verifies startup marks desktop, subscribes, then imports the shell. */
export async function expectOrderedDesktopStartup(
  hostController: MockDesktopHost,
): Promise<void> {
  const deferredSnap = makeDeferred<HostSnapshot>();
  let shellImported = false;
  hostController.setSnapshotHandler(() => {
    return deferredSnap.promise;
  });
  const bootPromise = startDesktop({
    loadDesktopStart: async () => {
      shellImported = true;
      hostController.order.push("import:DesktopStart");
      return await import("../DesktopStart");
    },
  });
  expect(document.documentElement.dataset.avaPlatform).toBe("desktop");
  expect(isDesktop()).toBe(true);
  await waitFor(() => {
    expect(hostController.order).toEqual([
      `listen:${HostContracts.EVENT_CHANNEL}`,
      `invoke:${HostContracts.snapshot.name}`,
    ]);
  });
  expect(shellImported).toBe(false);
  await act(async () => {
    deferredSnap.resolve(makeHostSnapshot({ seq: 1 }));
    await bootPromise;
  });
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
  await waitFor(() => {
    expect(hostController.order).toEqual([
      `listen:${HostContracts.EVENT_CHANNEL}`,
      `invoke:${HostContracts.snapshot.name}`,
      `invoke:${SessionContracts.snapshot.name}`,
      "import:DesktopStart",
      `invoke:${HostContracts.setMenu.name}`,
    ]);
  });
}

async function _retryHandshakeInArabic(
  hostController: MockDesktopHost,
): Promise<void> {
  await act(async () => {
    await activateLocale("ar");
  });
  await waitFor(() => {
    expect(document.documentElement.dir).toBe("rtl");
  });
  const retryButton = screen.getByRole("button");
  fireEvent.click(retryButton);
  fireEvent.click(retryButton);
  expect(screen.getByRole("alert")).toBeInTheDocument();
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
}

/** Verifies handshake recovery stays mounted and keeps Arabic RTL on retry. */
export async function expectRtlPreservedAcrossHandshakeRetry(
  hostController: MockDesktopHost,
): Promise<void> {
  const retryDeferred = makeDeferred<HostSnapshot>();
  let calls = 0;
  hostController.setSnapshotHandler(() => {
    calls += 1;
    return calls === 1
      ? Promise.reject(new Error("down"))
      : retryDeferred.promise;
  });
  await act(async () => {
    await startDesktop();
  });
  expectNoVisibleErrorCodes(await screen.findByRole("alert"));
  expect(DesktopDiagnostics.getSnapshot().handshake?.code).toBe(
    "host_unavailable",
  );

  await _retryHandshakeInArabic(hostController);

  const arabicSnap = makeHostSnapshot({
    seq: 1,
    parts: makeSinglePartState({ part: "session", state: "failed" }),
  });
  await settleSnapshotInAct({ deferred: retryDeferred, snapshot: arabicSnap });
  await waitFor(() => {
    expect(DesktopDiagnostics.getSnapshot().parts.session).toBe(
      "desktop_session_failed",
    );
  });
  expectNoVisibleErrorCodes(screen.getByRole("alert"));
  expect(document.documentElement.dir).toBe("rtl");
  expect(document.documentElement.lang).toBe("ar");
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" }),
  ).not.toBeInTheDocument();
}
