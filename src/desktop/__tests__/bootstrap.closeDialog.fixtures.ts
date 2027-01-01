/**
 * Scenario helpers for `bootstrap.lifecycle.test.tsx` covering close dialog
 * placement, focus trapping and restoration, and in-flight submissions.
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
  expectWaitingScreen,
  serveLogin,
} from "./bootstrap.browserLogin.fixtures";
import {
  makeDeferred,
  makeHostSnapshot,
  makeRetryablePartError,
  makeSinglePartState,
  mountStyleNonceElement,
} from "./bootstrap.fixtures";
import { bootDesktopWithSnapshot } from "./bootstrap.harness.fixtures";
import { emitCloseEventInAct } from "./bootstrap.lifecycle.fixtures";
import { expectAllRenderedStylesHaveNonce } from "./bootstrap.scenarios.fixtures";
import type { CloseReason } from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

function _expectDragRegionClear(main: Element | undefined): void {
  // Mac drag region stays outside main and free of controls.
  const dragRegion = document.querySelector("[data-tauri-drag-region]");
  expect(dragRegion).not.toBeNull();
  expect(main?.contains(dragRegion)).toBe(false);
  expect(dragRegion?.querySelector("button, a, input")).toBeNull();
}

function _expectFocusTrapped(options: {
  dialog: HTMLElement;
  stayButton: HTMLElement;
  confirmButton: HTMLElement;
}): void {
  const { dialog, stayButton, confirmButton } = options;
  // Backdrop click + Tab/Shift+Tab keeps focus trapped inside dialog.
  const backdrop = dialog.parentElement;
  if (!backdrop) {
    throw new Error("Expected backdrop element");
  }
  fireEvent.mouseDown(backdrop);
  stayButton.blur();
  fireEvent.keyDown(window, { key: "Tab", shiftKey: false });
  expect(stayButton).toHaveFocus();
  fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
  expect(confirmButton).toHaveFocus();
  fireEvent.keyDown(window, { key: "Tab", shiftKey: false });
  expect(stayButton).toHaveFocus();
}

/**
 * Verifies the close dialog for `reason` renders outside an inert `<main>`
 * with nonced styles, traps focus, and confirms the close.
 */
export async function expectAccessibleCloseDialog(options: {
  hostController: MockDesktopHost;
  reason: CloseReason;
  expectedTitle: string;
  expectedConfirm: string;
}): Promise<void> {
  const { hostController, reason, expectedTitle, expectedConfirm } = options;
  mountStyleNonceElement("tauri-close-nonce-99");
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1 }),
  });
  const main = document.querySelector("main");
  expect(main).not.toBeNull();

  await emitCloseEventInAct({ hostController, seq: 2, id: 17, reason });

  const dialog = await screen.findByRole("alertdialog");
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(dialog).toHaveAttribute("tabindex", "-1");
  expect(dialog).toHaveTextContent(expectedTitle);
  expect(main?.contains(dialog)).toBe(false);
  expect(main).toHaveAttribute("inert");
  expect(main).toHaveAttribute("aria-hidden", "true");

  const stayButton = within(dialog).getByRole("button", { name: "Stay" });
  const confirmButton = within(dialog).getByRole("button", {
    name: expectedConfirm,
  });
  expect(stayButton).toHaveFocus();
  expectAllRenderedStylesHaveNonce("tauri-close-nonce-99");

  _expectDragRegionClear(main ?? undefined);
  _expectFocusTrapped({ dialog, stayButton, confirmButton });

  fireEvent.click(confirmButton);
  await waitFor(() => {
    expect(hostController.closeReplies).toEqual([{ id: 17, allow: true }]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
  expect(main).not.toHaveAttribute("inert");
  expect(main).not.toHaveAttribute("aria-hidden");
}

async function _expectEscapeRestoresFocus(options: {
  hostController: MockDesktopHost;
  cancelButton: HTMLElement;
}): Promise<void> {
  const { hostController, cancelButton } = options;
  // Escape closes dialog and restores focus to previously focused control.
  cancelButton.focus();
  await emitCloseEventInAct({
    hostController,
    seq: 2,
    id: 5,
    reason: "quit",
  });
  expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  fireEvent.keyDown(window, { key: "Escape" });
  await waitFor(() => {
    expect(hostController.closeReplies).toEqual([{ id: 5, allow: false }]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
  expect(cancelButton).toHaveFocus();
  expect(hostController.session.cancelledLoginIds).toEqual([]);
}

/**
 * Verifies dismissing the close dialog with Escape or Stay restores focus
 * and keeps the open sign-in and the alert behind it.
 */
export async function expectDismissedCloseRestoresFocus(
  hostController: MockDesktopHost,
): Promise<void> {
  serveLogin({ hostController, seq: 1, status: "waiting" });
  const failedParts = makeSinglePartState({
    part: "database",
    state: "failed",
  });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: failedParts,
      partErrors: { database: makeRetryablePartError() },
    }),
  });

  const cancelButton = screen.getByRole("button", { name: "Cancel" });
  await _expectEscapeRestoresFocus({ hostController, cancelButton });

  // Stay click also preserves state and restores focus.
  const retryButton = screen.getByRole("button", { name: "Retry" });
  retryButton.focus();
  await emitCloseEventInAct({
    hostController,
    seq: 3,
    id: 6,
    reason: "window",
  });
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    expect(hostController.closeReplies).toEqual([
      { id: 5, allow: false },
      { id: 6, allow: false },
    ]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
  expect(retryButton).toHaveFocus();
  expectWaitingScreen();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Could not open local storage",
  );
}

/**
 * Verifies an in-flight close reply blocks further input and keeps Tab focus
 * on the dialog while its buttons are disabled.
 */
export async function expectInFlightCloseGuarded(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingReply = makeDeferred<undefined>();
  hostController.setCloseReplyHandler(() => {
    return pendingReply.promise;
  });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1 }),
  });
  await emitCloseEventInAct({
    hostController,
    seq: 2,
    id: 21,
    reason: "quit",
  });

  const dialog = await screen.findByRole("alertdialog");
  const stayButton = within(dialog).getByRole("button", { name: "Stay" });
  const quitButton = within(dialog).getByRole("button", {
    name: "Quit Avandar",
  });

  fireEvent.click(quitButton);
  await waitFor(() => {
    expect(stayButton).toBeDisabled();
    expect(quitButton).toBeDisabled();
  });

  // Escape and duplicate clicks do nothing while reply is in flight.
  fireEvent.keyDown(window, { key: "Escape" });
  fireEvent.click(stayButton);
  fireEvent.click(quitButton);
  expect(hostController.closeReplies).toEqual([{ id: 21, allow: true }]);

  // Tab while both buttons are disabled keeps focus on dialog container.
  fireEvent.keyDown(window, { key: "Tab" });
  expect(dialog).toHaveFocus();

  await act(async () => {
    pendingReply.resolve(undefined);
    await pendingReply.promise;
  });
  await waitFor(() => {
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
}
