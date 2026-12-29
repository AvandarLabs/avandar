/*
 * Packaged desktop launch spec driven through the embedded WebDriver server.
 * Exercises the real anonymous app across the web bundle sign-in route, the
 * signed-out desktop shell, and the browser handoff cancel flow without ever
 * submitting credentials.
 */

import assert from "node:assert/strict";
import { $, browser } from "@wdio/globals";
import {
  captureSessionScreenshot,
  detectReachableLaunchState,
  DISPOSABLE_CHECK_EMAIL,
  findVisibleButtonByText,
  getSessionWaitforTimeoutMs,
  isSelectorFocused,
  readVisibleText,
  recordSessionPhase,
} from "./driverSessionHelpers";
import type { ReachableLaunchState } from "./driverSessionHelpers";

async function _exerciseWebSignInRoute(
  options: Readonly<{ selector: string; timeoutMs: number }>,
): Promise<{ activeState: string; observedText: string }> {
  const emailInput = await $(options.selector);
  await emailInput.waitForClickable({ timeout: options.timeoutMs });
  await recordSessionPhase({ phase: "interact" });
  await emailInput.click();
  const focused = await isSelectorFocused(options.selector);
  assert.equal(focused, true, "Expected email input to take focus after click");
  await emailInput.setValue(DISPOSABLE_CHECK_EMAIL);
  const typedValue = await emailInput.getValue();
  assert.equal(
    typedValue,
    DISPOSABLE_CHECK_EMAIL,
    "Expected disposable email text in email input",
  );
  const headingText = await readVisibleText("body");
  return {
    activeState: "web-signin",
    observedText: headingText.slice(0, 200),
  };
}

async function _clickCancelAndVerifySettled(timeoutMs: number): Promise<string> {
  const cancelByTestId = await $('[data-testid="desktop-handoff-cancel"]');
  const cancelButton = (await cancelByTestId.isExisting())
    ? cancelByTestId
    : await findVisibleButtonByText("cancel");
  assert.ok(cancelButton !== undefined, "Expected a visible Cancel button");
  await cancelButton.waitForClickable({ timeout: timeoutMs });
  const beforeCancelText = await readVisibleText("body");
  assert.ok(
    beforeCancelText.length > 0,
    "Expected browser handoff confirmation text before cancel",
  );
  await cancelButton.click();
  await browser.waitUntil(
    async () => {
      const text = await readVisibleText("body");
      return text.length > 0;
    },
    {
      timeout: timeoutMs,
      interval: 200,
      timeoutMsg: "Expected desktop shell to remain responsive after cancel",
    },
  );
  return (await readVisibleText("body")).slice(0, 200);
}

async function _waitForSignedOutClickOutcome(
  options: Readonly<{ beforeText: string; timeoutMs: number }>,
): Promise<{ kind: "handoff" } | { kind: "explanatory"; text: string }> {
  return browser.waitUntil(
    async () => {
      const cancelControl = await findVisibleButtonByText("cancel");
      if (cancelControl !== undefined) {
        return { kind: "handoff" as const };
      }
      const alertEl = await $('[role="alert"], [role="status"]');
      if ((await alertEl.isExisting()) && (await alertEl.isDisplayed())) {
        const alertText = (await alertEl.getText()).trim();
        if (alertText.length > 0) {
          return { kind: "explanatory" as const, text: alertText };
        }
      }
      const currentText = await readVisibleText("body");
      if (currentText !== options.beforeText && currentText.length > 0) {
        return { kind: "explanatory" as const, text: currentText };
      }
      return undefined;
    },
    {
      timeout: options.timeoutMs,
      interval: 200,
      timeoutMsg:
        'Timed out waiting for explanatory state or browser handoff after clicking "Continue in your browser"',
    },
  );
}

async function _exerciseSignedOutDesktopShell(
  timeoutMs: number,
): Promise<{ activeState: string; observedText: string }> {
  const continueByTestId = await $('[data-testid="desktop-continue-browser"]');
  const continueButton = (await continueByTestId.isExisting())
    ? continueByTestId
    : await findVisibleButtonByText("continue in your browser");
  assert.ok(
    continueButton !== undefined,
    'Expected visible "Continue in your browser" button',
  );
  await continueButton.waitForClickable({ timeout: timeoutMs });
  const beforeText = await readVisibleText("body");
  await recordSessionPhase({ phase: "interact" });
  await continueButton.click();
  const outcome = await _waitForSignedOutClickOutcome({
    beforeText,
    timeoutMs,
  });
  if (outcome.kind === "handoff") {
    const observedText = await _clickCancelAndVerifySettled(timeoutMs);
    return { activeState: "desktop-browser-handoff", observedText };
  }
  return {
    activeState: "desktop-signed-out",
    observedText: outcome.text.slice(0, 200),
  };
}

async function _runStateAction(
  options: Readonly<{ state: ReachableLaunchState; timeoutMs: number }>,
): Promise<{ activeState: string; observedText: string }> {
  if (options.state.kind === "web-signin") {
    return _exerciseWebSignInRoute({
      selector: options.state.selector,
      timeoutMs: options.timeoutMs,
    });
  }
  if (options.state.kind === "desktop-signed-out") {
    return _exerciseSignedOutDesktopShell(options.timeoutMs);
  }
  await recordSessionPhase({ phase: "interact" });
  const observedText = await _clickCancelAndVerifySettled(options.timeoutMs);
  return { activeState: "desktop-browser-handoff", observedText };
}

describe("packaged desktop launch", () => {
  it("opens the anonymous app, exercises a reachable control without credentials, and captures a screenshot", async () => {
    const timeoutMs = getSessionWaitforTimeoutMs();
    const state = await browser.waitUntil(
      async () => {
        return detectReachableLaunchState();
      },
      {
        timeout: timeoutMs,
        interval: 250,
        timeoutMsg:
          "Timed out waiting for an interactive anonymous control to appear in the desktop window",
      },
    );
    await recordSessionPhase({ phase: "ready" });
    const result = await _runStateAction({ state, timeoutMs });
    const screenshot = await captureSessionScreenshot("launch.png");
    assert.ok(
      screenshot.screenshotBytes > 0,
      screenshot.screenshotReason ?? "Expected non-empty launch screenshot",
    );
    await recordSessionPhase({
      phase: "complete",
      patch: {
        status: "passed",
        activeState: result.activeState,
        observedText: result.observedText,
      },
    });
  });
});
