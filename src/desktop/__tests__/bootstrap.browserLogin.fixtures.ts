/**
 * Scenario helpers for the browser sign-in tests: a host with a sign-in under
 * way, and what the window offers while it runs and after it has ended.
 */

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { expectNoVisibleErrorCodes } from "./bootstrap.copy.fixtures";
import {
  makeDeferred,
  makeHostSnapshot,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import { bootDesktopWithSnapshot } from "./bootstrap.harness.fixtures";
import {
  emitSession,
  expectPersonShown,
  expectSignInOffered,
  serveSession,
} from "./bootstrap.session.fixtures";
import type { HostErrorCode } from "$/platform/ipc/contracts/HostContracts";
import type {
  LoginStatus,
  SessionLogin,
  SessionSnapshot,
} from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

/** The sign-in that is open first. */
export const FIRST_LOGIN_ID = "22222222-2222-4222-8222-222222222222";

/** The sign-in that replaces the first one. */
const SECOND_LOGIN_ID = "33333333-3333-4333-8333-333333333333";

type LoginOptions = {
  hostController: MockDesktopHost;
  seq: number;
  status: LoginStatus;
  id?: string;
  state?: "signedOut" | "rejected";
};

function _makeLogin(options: LoginOptions): SessionLogin {
  // Long past, because only the host decides when a sign-in is over.
  return {
    id: options.id ?? FIRST_LOGIN_ID,
    expiresAt: 1,
    status: options.status,
  };
}

/** Answers every later session read with a browser sign-in. */
export function serveLogin(options: LoginOptions): void {
  const { hostController, seq, state = "signedOut" } = options;
  hostController.session.onRead = async () => {
    return { seq, state, login: _makeLogin(options) };
  };
}

/** Serves a changed browser sign-in and then the event that reports it. */
export async function changeLogin(options: LoginOptions): Promise<void> {
  const { hostController, seq, state = "signedOut" } = options;
  serveLogin(options);
  await emitSession({ hostController, seq, state });
}

/** Boots a window with every part ready and the session as it is served. */
export async function bootReadyWindow(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
  });
}

/** Boots a window that already has a browser sign-in. */
export async function bootWithLogin(
  options: Omit<LoginOptions, "seq">,
): Promise<void> {
  serveLogin({ ...options, seq: 1 });
  await bootReadyWindow(options.hostController);
}

/** Makes the next start open a new sign-in and report it, as the host does. */
export function openLoginOnStart(options: {
  hostController: MockDesktopHost;
  seq: number;
  id: string;
}): void {
  const { hostController, seq, id } = options;
  hostController.session.onStartLogin = async () => {
    serveLogin({ hostController, seq, id, status: "waiting" });
    hostController.emitHostEvent({
      seq,
      kind: "session",
      payload: { state: "signedOut" },
    });
    return id;
  };
}

/** Clicks a button of the window by its English label. */
export function clickButton(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** The names of the buttons that act on the sign-in, in the tab order. */
export function getSignInButtonNames(): Array<string | null> {
  const region = screen.getByRole("group", { name: "Sign in" });
  return Array.from(region.querySelectorAll("button"), (button) => {
    return button.textContent;
  });
}

/** The window waits for the browser, and offers no second way to start. */
export function expectWaitingScreen(): void {
  expect(screen.getByText("Waiting for the browser")).toBeVisible();
  expect(getSignInButtonNames()).toEqual(["Cancel", "Try again"]);
}

/** No sign-in runs in the window, and the first button is back. */
export function expectNoLoginShown(): void {
  expectSignInOffered();
  expect(getSignInButtonNames()).toEqual(["Continue in your browser"]);
  expect(screen.queryByText("Waiting for the browser")).toBeNull();
}

/** Opens the browser only after the click, and then waits for it. */
export async function expectStartOnlyAfterClick(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootReadyWindow(hostController);
  expectNoLoginShown();
  expect(hostController.session.startLoginCount).toBe(0);
  openLoginOnStart({ hostController, seq: 2, id: FIRST_LOGIN_ID });
  clickButton("Continue in your browser");
  await waitFor(expectWaitingScreen);
  expect(hostController.session.startLoginCount).toBe(1);
}

/** Starts one sign-in for two clicks, and says that it is under way. */
export async function expectOneStartPerClick(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootReadyWindow(hostController);
  const answer = makeDeferred<string>();
  hostController.session.onStartLogin = () => {
    return answer.promise;
  };
  const button = screen.getByRole("button", {
    name: "Continue in your browser",
  });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(hostController.session.startLoginCount).toBe(1);
  await act(async () => {
    answer.resolve(FIRST_LOGIN_ID);
    await answer.promise;
  });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
}

/** Replaces the open sign-in, and cancels the new one by its own ID. */
export async function expectTryAgainReplacesLogin(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootWithLogin({ hostController, status: "waiting" });
  const answer = makeDeferred<string>();
  hostController.session.onStartLogin = () => {
    return answer.promise;
  };
  clickButton("Try again");
  // The host would answer a cancel of the old sign-in, and open the new one.
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await act(async () => {
    serveLogin({
      hostController,
      seq: 2,
      id: SECOND_LOGIN_ID,
      status: "waiting",
    });
    answer.resolve(SECOND_LOGIN_ID);
    await answer.promise;
  });
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });
  expectWaitingScreen();
  expect(hostController.session.startLoginCount).toBe(1);
  expect(hostController.session.cancelledLoginIds).toEqual([]);
  clickButton("Cancel");
  await waitFor(() => {
    expect(hostController.session.cancelledLoginIds).toEqual([SECOND_LOGIN_ID]);
  });
}

/** Offers a new start while the answer to Cancel is still on its way. */
export async function expectScreenLeftBeforeCancelAnswers(options: {
  hostController: MockDesktopHost;
  status: "waiting" | "finishing";
}): Promise<void> {
  const { hostController, status } = options;
  await bootWithLogin({ hostController, status });
  const answer = makeDeferred<undefined>();
  hostController.session.onCancelLogin = () => {
    return answer.promise;
  };
  clickButton("Cancel");
  expect(hostController.session.cancelledLoginIds).toEqual([FIRST_LOGIN_ID]);
  serveSession({ hostController, seq: 2, state: "signedOut" });
  await emitSession({ hostController, seq: 2, state: "signedOut" });
  await waitFor(expectNoLoginShown);

  openLoginOnStart({ hostController, seq: 3, id: SECOND_LOGIN_ID });
  clickButton("Continue in your browser");
  await waitFor(expectWaitingScreen);
  // The late answer belongs to the sign-in before.
  await act(async () => {
    answer.reject(new Error("MARKER late answer"));
    await answer.promise.catch(() => {
      return undefined;
    });
  });
  expectWaitingScreen();
  expect(screen.queryByRole("alert")).toBeNull();
}

/** Never flashes the first button while a session read is under way. */
export async function expectNoFlashWhileReading(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootWithLogin({ hostController, status: "waiting" });
  const read = makeDeferred<SessionSnapshot>();
  hostController.session.onRead = () => {
    return read.promise;
  };
  await emitSession({ hostController, seq: 2, state: "signedOut" });
  expectWaitingScreen();
  await act(async () => {
    read.resolve({
      seq: 2,
      state: "signedOut",
      login: { id: FIRST_LOGIN_ID, expiresAt: 1, status: "finishing" },
    });
    await read.promise;
  });
  expectFinishingScreen();
}

/** The app finishes the sign-in, and only Cancel can still end it. */
export function expectFinishingScreen(): void {
  expect(screen.getByText("Finishing your sign-in")).toBeVisible();
  expect(getSignInButtonNames()).toEqual(["Cancel"]);
  expect(screen.queryByText("Waiting for the browser")).toBeNull();
}

/** Names the person once the app is signed in, and forgets the sign-in. */
export async function expectPersonAfterLogin(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootWithLogin({ hostController, status: "finishing" });
  serveSession({ hostController, seq: 2, state: "online" });
  await emitSession({ hostController, seq: 2, state: "online" });
  await waitFor(expectPersonShown);
  expect(screen.queryByText("Finishing your sign-in")).toBeNull();

  serveSession({ hostController, seq: 3, state: "signedOut" });
  await emitSession({ hostController, seq: 3, state: "signedOut" });
  await waitFor(expectNoLoginShown);
}

/** Explains why a sign-in ended, and starts the next one from there. */
export async function expectEndedLoginExplained(options: {
  hostController: MockDesktopHost;
  status: LoginStatus;
  title: string;
  nextStep: RegExp;
}): Promise<void> {
  const { hostController, status, title, nextStep } = options;
  await bootWithLogin({ hostController, status: "waiting" });
  await changeLogin({ hostController, seq: 2, status });
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(title);
  expect(alert).toHaveTextContent(nextStep);
  expect(getSignInButtonNames()).toEqual(["Try again"]);
  expect(hostController.session.startLoginCount).toBe(0);

  openLoginOnStart({ hostController, seq: 3, id: SECOND_LOGIN_ID });
  clickButton("Try again");
  await waitFor(expectWaitingScreen);
  expect(screen.queryByRole("alert")).toBeNull();
}

/** Explains a sign-in that could not start, and offers another start. */
export async function expectFailedStartExplained(options: {
  hostController: MockDesktopHost;
  error: unknown;
  explanation: RegExp;
}): Promise<void> {
  const { hostController, error, explanation } = options;
  await bootReadyWindow(hostController);
  hostController.session.onStartLogin = async () => {
    throw error;
  };
  clickButton("Continue in your browser");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not start the sign-in");
  expect(alert).toHaveTextContent(explanation);
  expect(document.body).not.toHaveTextContent("MARKER");
  expectNoVisibleErrorCodes(alert);
  expectNoLoginShown();

  openLoginOnStart({ hostController, seq: 2, id: FIRST_LOGIN_ID });
  clickButton("Continue in your browser");
  await waitFor(expectWaitingScreen);
  expect(screen.queryByRole("alert")).toBeNull();
}

/** Trusts the snapshot when a start got no answer but did open the page. */
export async function expectUnansweredStartFollowed(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootReadyWindow(hostController);
  hostController.session.onStartLogin = async () => {
    serveLogin({ hostController, seq: 2, status: "waiting" });
    throw new Error("MARKER transport failure");
  };
  clickButton("Continue in your browser");
  await waitFor(expectWaitingScreen);
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });
  expect(screen.queryByRole("alert")).toBeNull();
}

/** Names Cancel again while a sign-in that was not cancelled stays open. */
export async function expectUnansweredCancelExplained(
  hostController: MockDesktopHost,
): Promise<void> {
  await bootWithLogin({ hostController, status: "waiting" });
  hostController.session.onCancelLogin = async () => {
    throw new Error("MARKER transport failure");
  };
  clickButton("Cancel");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not cancel the sign-in");
  expect(alert).toHaveTextContent(/select Cancel again/i);
  expect(document.body).not.toHaveTextContent("MARKER");
  expectWaitingScreen();

  hostController.session.onCancelLogin = async () => {
    serveSession({ hostController, seq: 2, state: "signedOut" });
    return undefined;
  };
  clickButton("Cancel");
  await waitFor(expectNoLoginShown);
  expect(screen.queryByRole("alert")).toBeNull();
}

/** Says what a cancel left behind on this computer, and what ends it. */
export async function expectUnfinishedCancelExplained(options: {
  hostController: MockDesktopHost;
  code: HostErrorCode;
}): Promise<void> {
  const { hostController, code } = options;
  await bootWithLogin({ hostController, status: "waiting" });
  hostController.session.onCancelLogin = async () => {
    serveSession({ hostController, seq: 2, state: "signedOut" });
    throw { code, retryable: true, details: {} };
  };
  clickButton("Cancel");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not finish cancelling the sign-in");
  expect(alert).toHaveTextContent(/password storage/i);
  expectNoVisibleErrorCodes(alert);
  expectNoLoginShown();
}
