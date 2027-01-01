/**
 * Scenario helpers for `bootstrap.test.tsx` covering the signed-out
 * "Continue in your browser" action and its note.
 */

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import {
  makeHostSnapshot,
  makeRetryablePartError,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import {
  bootDesktopWithSnapshot,
  emitPartsEventInAct,
  makeStartupFailureSnapshot,
} from "./bootstrap.harness.fixtures";
import type { MockDesktopHost } from "./bootstrap.fixtures";

function _getBrowserButton(): HTMLElement {
  return screen.getByRole("button", { name: "Continue in your browser" });
}

function _expectSignedOutNote(): void {
  expect(screen.getByRole("status")).toHaveTextContent(
    /not available in this desktop build yet/i,
  );
}

/**
 * Verifies the signed-out action takes keyboard focus and reveals its note
 * on click while a failed part also offers Retry.
 */
export async function expectSignedOutNoteAndKeyboardFocus(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeStartupFailureSnapshot({ part: "database", retryable: true }),
  });
  const browserButton = _getBrowserButton();
  expect(browserButton).toBeVisible();
  expect(browserButton).toHaveAttribute("aria-expanded", "false");
  browserButton.focus();
  expect(browserButton).toHaveFocus();
  fireEvent.click(browserButton);
  await waitFor(_expectSignedOutNote);
  expect(browserButton).toHaveAttribute("aria-expanded", "true");
  screen.getByRole("button", { name: "Retry" }).focus();
  expect(screen.getByRole("button", { name: "Retry" })).toHaveFocus();
}

async function _expectNoteSurvivesRecovery(options: {
  hostController: MockDesktopHost;
  browserButton: HTMLElement;
}): Promise<void> {
  const { hostController, browserButton } = options;
  fireEvent.click(browserButton);
  await waitFor(_expectSignedOutNote);
  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: READY_HOST_PARTS,
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(_getBrowserButton()).toBeVisible();
  _expectSignedOutNote();
}

/**
 * Verifies the signed-out action and its open note stay mounted when the
 * session starts ready and a failed database recovers.
 */
export async function expectSignedOutNoteKeptWithReadySession(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: { session: "ready", database: "failed", query: "ready" },
      partErrors: { database: makeRetryablePartError() },
    }),
  });
  const readySessionButton = _getBrowserButton();
  expect(readySessionButton).toBeVisible();
  await _expectNoteSurvivesRecovery({
    hostController,
    browserButton: readySessionButton,
  });
}

/**
 * Verifies the signed-out action and its open note stay mounted when a
 * failed session recovers.
 */
export async function expectSignedOutNoteKeptAfterSessionRecovers(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: { session: "failed", database: "ready", query: "ready" },
      partErrors: { session: makeRetryablePartError() },
    }),
  });
  await _expectNoteSurvivesRecovery({
    hostController,
    browserButton: _getBrowserButton(),
  });
}
