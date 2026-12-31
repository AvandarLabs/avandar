/**
 * Scenario helpers for `bootstrap.session.test.tsx` covering sign-out from the
 * window, and what a person reads when it did not finish.
 */

import { noop } from "@avandar/utils";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import {
  makeDeferred,
  makeHostSnapshot,
  makeSinglePartState,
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
import type { HostError } from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

/** Signs out from the window, and explains an answer that never came. */
export async function expectSignOutFromWindow(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController, "offlineKnown");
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
    serveSession({ hostController, seq: 2, state: "signedOut" });
    hostController.emitHostEvent({
      seq: 2,
      kind: "session",
      payload: { state: "signedOut" },
    });
    return undefined;
  };
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(expectSignInOffered);
  expectPersonHidden();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(hostController.session.signOutCount).toBe(2);
}

/**
 * Signs out while another copy holds the profile and the credential store
 * refuses the removal, so the store is what the person must fix.
 */
async function _signOutWithRefusingStore(options: {
  hostController: MockDesktopHost;
  storeError: HostError;
}): Promise<void> {
  const { hostController, storeError } = options;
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
  expectPersonShown();
  hostController.session.onSignOut = async () => {
    serveSession({ hostController, seq: 3, state: "storeLocked" });
    hostController.emitHostEvent({
      seq: 2,
      kind: "session",
      payload: { state: "storeLocked" },
    });
    hostController.emitHostEvent({
      seq: 3,
      kind: "parts",
      payload: {
        ...makeSinglePartState({ part: "session", state: "failed" }),
        partErrors: { session: storeError },
      },
    });
    throw storeError;
  };
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => {
    expect(screen.getByText("Could not finish signing you out")).toBeVisible();
  });
  expect(document.body).not.toHaveTextContent("Another open copy of Avandar");
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" }),
  ).toBeNull();
}

/** Says that unlocking and Retry finish the sign-out, and then they do. */
export async function expectUnfinishedSignOutCompletedByRetry(
  hostController: MockDesktopHost,
): Promise<void> {
  await _signOutWithRefusingStore({
    hostController,
    storeError: {
      code: "credential_store_locked",
      retryable: true,
      details: {},
    },
  });
  expect(
    screen.getByText(/unlock .* select Retry .* to finish signing out/i),
  ).toBeVisible();
  hostController.setRetryHandler(async () => {
    serveSession({ hostController, seq: 5, state: "signedOut" });
    hostController.emitHostEvent({
      seq: 4,
      kind: "parts",
      payload: makeSinglePartState({ part: "session", state: "starting" }),
    });
    hostController.emitHostEvent({
      seq: 5,
      kind: "session",
      payload: { state: "signedOut" },
    });
    hostController.emitHostEvent({
      seq: 6,
      kind: "parts",
      payload: makeSinglePartState({ part: "session", state: "ready" }),
    });
    return undefined;
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(expectSignInOffered);
  expectPersonHidden();
  expect(screen.queryByRole("alert")).toBeNull();
}

/**
 * Signs out of a running session part. The person disappears first, then the
 * credential store refuses the removal, and the command answers last.
 */
export async function expectRefusedSignOutOfRunningPartExplained(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootSignedIn(hostController);
  const answer = makeDeferred<undefined>();
  hostController.session.onSignOut = () => {
    return answer.promise;
  };
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  serveSession({ hostController, seq: 2, state: "signedOut" });
  await emitSession({ hostController, seq: 2, state: "signedOut" });
  expectPersonHidden();
  expectSignInOffered();

  serveSession({ hostController, seq: 4, state: "storeLocked" });
  await emitSession({ hostController, seq: 3, state: "storeLocked" });
  const storeError: HostError = {
    code: "credential_store_locked",
    retryable: true,
    details: {},
  };
  await emitPartsEventInAct({
    hostController,
    seq: 4,
    parts: makeSinglePartState({ part: "session", state: "failed" }),
    partErrors: { session: storeError },
  });
  await act(async () => {
    answer.reject(storeError);
    await answer.promise.catch(noop);
  });
  expect(screen.getByText("Could not finish signing you out")).toBeVisible();
  expect(
    screen.getByText(/unlock .* select Retry .* to finish signing out/i),
  ).toBeVisible();
  expectPersonHidden();
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" }),
  ).toBeNull();
}

/** Names no Retry when the credential store will not ask the person again. */
export async function expectUnfinishedSignOutWithoutRetry(
  hostController: MockDesktopHost,
): Promise<void> {
  await _signOutWithRefusingStore({
    hostController,
    storeError: {
      code: "credential_access_denied",
      retryable: false,
      details: {},
    },
  });
  expect(document.body).toHaveTextContent(/still signed in, sign out again/i);
  expect(document.body).not.toHaveTextContent(/select Retry/i);
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
}
