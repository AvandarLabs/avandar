/**
 * Scenario helpers for `bootstrap.test.tsx` covering the browser sign-in beside
 * parts of the app that have failed and then recover.
 */

import { screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import {
  clickButton,
  expectWaitingScreen,
  FIRST_LOGIN_ID,
  openLoginOnStart,
  serveLogin,
} from "./bootstrap.browserLogin.fixtures";
import {
  makeHostSnapshot,
  makeRetryablePartError,
  makeSinglePartState,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import {
  bootDesktopWithSnapshot,
  emitPartsEventInAct,
  makeStartupFailureSnapshot,
} from "./bootstrap.harness.fixtures";
import type { Part } from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

/**
 * Verifies the sign-in button and the Retry of a failed part both take the
 * keyboard focus, and that the sign-in opens beside the failure.
 */
export async function expectSignInBesideFailedPart(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeStartupFailureSnapshot({ part: "database", retryable: true }),
  });
  const browserButton = screen.getByRole("button", {
    name: "Continue in your browser",
  });
  expect(browserButton).toBeVisible();
  browserButton.focus();
  expect(browserButton).toHaveFocus();
  const retryButton = screen.getByRole("button", { name: "Retry" });
  retryButton.focus();
  expect(retryButton).toHaveFocus();

  openLoginOnStart({ hostController, seq: 2, id: FIRST_LOGIN_ID });
  clickButton("Continue in your browser");
  await waitFor(expectWaitingScreen);
  expect(retryButton).toHaveFocus();
}

/**
 * Verifies the waiting screen and the focus in it stay as they are when a
 * failed part recovers.
 */
export async function expectOpenSignInKeptAfterPartRecovers(options: {
  hostController: MockDesktopHost;
  part: Part;
}): Promise<void> {
  const { hostController, part } = options;
  serveLogin({ hostController, seq: 1, status: "waiting" });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: makeSinglePartState({ part, state: "failed", fallback: "ready" }),
      partErrors: { [part]: makeRetryablePartError() },
    }),
  });
  const cancelButton = screen.getByRole("button", { name: "Cancel" });
  cancelButton.focus();
  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: READY_HOST_PARTS,
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expectWaitingScreen();
  expect(cancelButton).toHaveFocus();
}
