/**
 * Behavioral tests for signing in through the browser: what the window offers
 * while the browser has the person, and what it says when a sign-in has ended.
 */

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { activateLocale } from "@/i18n/i18n";
import {
  bootReadyWindow,
  bootWithLogin,
  changeLogin,
  clickButton,
  expectEndedLoginExplained,
  expectFailedStartExplained,
  expectFinishingScreen,
  expectNoFlashWhileReading,
  expectNoLoginShown,
  expectOneStartPerClick,
  expectPersonAfterLogin,
  expectScreenLeftBeforeCancelAnswers,
  expectStartOnlyAfterClick,
  expectTryAgainReplacesLogin,
  expectUnansweredCancelExplained,
  expectUnansweredStartFollowed,
  expectUnfinishedCancelExplained,
  expectWaitingScreen,
  FIRST_LOGIN_ID,
  openLoginOnStart,
  SECOND_LOGIN_ID,
  serveLogin,
} from "./bootstrap.browserLogin.fixtures";
import { makeDeferred, makeMockDesktopHost } from "./bootstrap.fixtures";
import {
  preloadDesktopUi,
  resetBootstrapHarness,
  tearDownBootstrapHarness,
} from "./bootstrap.harness.fixtures";
import {
  emitSession,
  makeSessionSnapshot,
  serveSession,
} from "./bootstrap.session.fixtures";
import type { SessionSnapshot } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";

const mockHost = vi.hoisted(() => {
  return { invoke: vi.fn(), listen: vi.fn() };
});

vi.mock("@mantine/core/styles.css", () => {
  return {};
});
vi.mock("@/config/Theme/animationPresets.css", () => {
  return {};
});
vi.mock("../desktop.css", () => {
  return {};
});
vi.mock("@tauri-apps/api/core", () => {
  return {
    invoke: (...a: unknown[]) => {
      return mockHost.invoke(...a);
    },
  };
});
vi.mock("@tauri-apps/api/event", () => {
  return {
    listen: (...a: unknown[]) => {
      return mockHost.listen(...a);
    },
  };
});

const hostController = makeMockDesktopHost();

beforeAll(preloadDesktopUi, 15_000);

beforeEach(() => {
  resetBootstrapHarness({ hostController, mockHost });
});

afterEach(tearDownBootstrapHarness);

/**
 * Selects a button that has the focus. The button is disabled until the host
 * answers, and a browser then takes the focus away from it. jsdom does not, and
 * it ignores `blur` on a disabled button, so the focus leaves over the region.
 */
function _selectFocusedButton(name: string): void {
  const button = screen.getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
  expect(button).toBeDisabled();
  const region = screen.getByRole("group", { name: "Sign in" });
  region.focus();
  region.blur();
  expect(document.body).toHaveFocus();
}

function _expectSignInRegionFocused(): void {
  expect(screen.getByRole("group", { name: "Sign in" })).toHaveFocus();
}

/** The window after a restart decides which control ends the sign-in. */
function _expectCancelAfterRestartExplained(): void {
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(
    /waits for the browser again after a restart, select Cancel there/i,
  );
  expect(alert).toHaveTextContent(/opens signed in, select Sign out/i);
}

describe("desktop browser sign-in", () => {
  it("opens the browser only after a click", async () => {
    await expectStartOnlyAfterClick(hostController);
  });

  it("starts one sign-in for a double click", async () => {
    await expectOneStartPerClick(hostController);
  });

  it("shows an open sign-in after an app start without starting another", async () => {
    await bootWithLogin({ hostController, status: "waiting" });
    expectWaitingScreen();
    expect(hostController.session.startLoginCount).toBe(0);
    expect(document.body).toHaveFocus();
  });

  it("replaces the open sign-in on Try again and then cancels the new one", async () => {
    await expectTryAgainReplacesLogin(hostController);
  });

  it("offers only Cancel while the app finishes the sign-in", async () => {
    await bootWithLogin({ hostController, status: "waiting" });
    await changeLogin({ hostController, seq: 2, status: "finishing" });
    await waitFor(() => {
      expectFinishingScreen();
    });
  });

  it.each(["waiting", "finishing"] as const)(
    "leaves the %s screen before Cancel has its answer",
    async (status) => {
      await expectScreenLeftBeforeCancelAnswers({ hostController, status });
    },
  );

  it("keeps the waiting screen until the session read has answered", async () => {
    await expectNoFlashWhileReading(hostController);
  });

  it("names the person after the sign-in and forgets it for the next one", async () => {
    await expectPersonAfterLogin(hostController);
  });

  it.each([
    {
      status: "browserNotOpened",
      title: "Could not open your browser",
      nextStep: /default browser is set .* select Try again/i,
    },
    {
      status: "expired",
      title: "The sign-in took too long",
      nextStep: /select Try again to open a new one/i,
    },
    {
      status: "refused",
      title: "The sign-in was refused",
      nextStep: /select Try again to start over/i,
    },
    {
      status: "connectionFailed",
      title: "Could not finish signing you in",
      nextStep: /check your internet connection, then select Try again/i,
    },
  ] as const)(
    "explains the status $status and starts again only on Try again",
    async (testCase) => {
      await expectEndedLoginExplained({ hostController, ...testCase });
    },
  );

  it.each([
    {
      cause: "the password storage is locked",
      error: { code: "credential_store_locked", retryable: true, details: {} },
      explanation: /is locked.*unlock it, then start the sign-in again/i,
    },
    {
      cause: "the password storage can ask again",
      error: { code: "credential_access_denied", retryable: true, details: {} },
      explanation: /start the sign-in again, then allow access/i,
    },
    {
      cause: "the password storage does not ask again",
      error: {
        code: "credential_access_denied",
        retryable: false,
        details: {},
      },
      explanation: /then restart Avandar/i,
    },
    {
      cause: "the password storage is missing",
      error: { code: "storage_unavailable", retryable: true, details: {} },
      explanation: /check that it is available/i,
    },
    {
      cause: "the host names no cause",
      error: { code: "internal_error", retryable: true, details: {} },
      explanation: /no sign-in page opened/i,
    },
    {
      cause: "the host does not answer",
      error: new Error("MARKER transport failure"),
      explanation: /or restart Avandar if this keeps happening/i,
    },
  ])("explains a failed start when $cause", async ({ error, explanation }) => {
    await expectFailedStartExplained({ hostController, error, explanation });
  });

  it("waits for the browser when an unanswered start did open the page", async () => {
    await expectUnansweredStartFollowed(hostController);
  });

  it("explains an unanswered Cancel while the sign-in is still open", async () => {
    await expectUnansweredCancelExplained(hostController);
  });

  it.each([
    "credential_store_locked",
    "credential_access_denied",
    "storage_unavailable",
  ] as const)(
    "names the password storage when a Cancel ends with %s",
    async (code) => {
      await expectUnfinishedCancelExplained({ hostController, code });
      expect(screen.getByRole("alert")).toHaveTextContent(
        /check that your computer's password storage is unlocked/i,
      );
      _expectCancelAfterRestartExplained();
    },
  );

  it("names no cause for an unfinished Cancel that the host does not explain", async () => {
    await expectUnfinishedCancelExplained({
      hostController,
      code: "internal_error",
    });
    const alert = screen.getByRole("alert");
    expect(alert).not.toHaveTextContent(/password storage/i);
    _expectCancelAfterRestartExplained();
  });

  it("starts no second sign-in while the first one is not known yet", async () => {
    await bootReadyWindow(hostController);
    const earlierRead = makeDeferred<SessionSnapshot>();
    hostController.session.onRead = () => {
      return earlierRead.promise;
    };
    await emitSession({ hostController, seq: 2, state: "signedOut" });
    hostController.session.onStartLogin = async () => {
      return FIRST_LOGIN_ID;
    };
    await act(async () => {
      clickButton("Continue in your browser");
    });
    const button = screen.getByRole("button", {
      name: "Continue in your browser",
    });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(hostController.session.startLoginCount).toBe(1);

    // The read that ran already began before the start.
    serveLogin({ hostController, seq: 3, status: "waiting" });
    await act(async () => {
      earlierRead.resolve(makeSessionSnapshot({ seq: 2, state: "signedOut" }));
      await earlierRead.promise;
    });
    await waitFor(expectWaitingScreen);
  });

  it("replaces the ended-session notice with the sign-in that follows it", async () => {
    serveSession({ hostController, seq: 1, state: "rejected" });
    await bootReadyWindow(hostController);
    expect(screen.getByText("Your session has ended")).toBeVisible();
    clickButton("Continue in your browser");
    await changeLogin({
      hostController,
      seq: 2,
      status: "waiting",
      state: "rejected",
    });
    await waitFor(expectWaitingScreen);
    expect(screen.queryByText("Your session has ended")).toBeNull();
  });

  it("keeps the keyboard focus beside the controls that replace a button", async () => {
    await bootReadyWindow(hostController);
    const region = screen.getByRole("group", { name: "Sign in" });
    openLoginOnStart({ hostController, seq: 2, id: FIRST_LOGIN_ID });
    screen.getByRole("button", { name: "Continue in your browser" }).focus();
    clickButton("Continue in your browser");
    await waitFor(expectWaitingScreen);
    expect(region).toHaveFocus();

    const cancelButton = screen.getByRole("button", { name: "Cancel" });
    cancelButton.focus();
    await changeLogin({ hostController, seq: 3, status: "finishing" });
    await waitFor(expectFinishingScreen);
    expect(cancelButton).toHaveFocus();

    hostController.session.onCancelLogin = async () => {
      serveSession({ hostController, seq: 4, state: "signedOut" });
      return undefined;
    };
    clickButton("Cancel");
    await waitFor(expectNoLoginShown);
    expect(region).toHaveFocus();
  });

  it("keeps the keyboard focus beside the button of a start that failed", async () => {
    await bootReadyWindow(hostController);
    const answer = makeDeferred<string>();
    hostController.session.onStartLogin = () => {
      return answer.promise;
    };
    _selectFocusedButton("Continue in your browser");
    answer.reject(new Error("MARKER transport failure"));
    expect(await screen.findByRole("alert")).toBeVisible();
    _expectSignInRegionFocused();
  });

  it("keeps the keyboard focus beside the controls of a Cancel that failed", async () => {
    await bootWithLogin({ hostController, status: "waiting" });
    const answer = makeDeferred<undefined>();
    hostController.session.onCancelLogin = () => {
      return answer.promise;
    };
    _selectFocusedButton("Cancel");
    answer.reject(new Error("MARKER transport failure"));
    expect(await screen.findByRole("alert")).toBeVisible();
    _expectSignInRegionFocused();
  });

  it("keeps the keyboard focus beside the controls of the next sign-in", async () => {
    await bootWithLogin({ hostController, status: "waiting" });
    const answer = makeDeferred<string>();
    hostController.session.onStartLogin = () => {
      return answer.promise;
    };
    _selectFocusedButton("Try again");
    // The next sign-in shows before the host has answered.
    await changeLogin({
      hostController,
      seq: 2,
      id: SECOND_LOGIN_ID,
      status: "waiting",
    });
    await waitFor(_expectSignInRegionFocused);
    answer.resolve(SECOND_LOGIN_ID);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    });
  });

  it("shows the waiting screen in Arabic from right to left", async () => {
    await bootWithLogin({ hostController, status: "waiting" });
    await act(async () => {
      await activateLocale("ar");
    });
    await waitFor(() => {
      expect(document.documentElement.dir).toBe("rtl");
    });
    expect(screen.getByText("في انتظار المتصفح")).toBeVisible();
    expect(screen.getByRole("button", { name: "إلغاء" })).toBeVisible();
    expect(screen.getByRole("button", { name: "حاول مرة أخرى" })).toBeVisible();
    expect(screen.queryByText("Waiting for the browser")).toBeNull();
  });
});
