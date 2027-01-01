/*
 * Interactive desktop inspection spec sharing the embedded WebDriver session.
 * Opens the packaged app, reads visible text, starts and cancels a browser
 * sign-in or clicks another safe control, types disposable text when an input
 * is present, and saves a PNG.
 */

import assert from "node:assert/strict";
import { $, browser } from "@wdio/globals";
import { BROWSER_LOGIN_SELECTORS } from "../scripts/driver/browserLoginSelectors.constants";
import {
  sanitizeDriverText,
  shouldRunInspectTypeStep,
} from "../scripts/driver/driverEvidenceHelpers";
import {
  DesktopStartupChecks,
  captureSessionScreenshot,
  DISPOSABLE_INSPECT_EMAIL,
  getInspectConfigFromEnv,
  getSessionWaitforTimeoutMs,
  readVisibleText,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";
import type { SessionInspectConfig } from "./driverSessionHelpers/driverSessionHelpers";

type ClickResult = {
  activeState: string;
  /** What the window showed only until the sign-in was cancelled. */
  waitingText?: string;
};

async function _runClickStep(
  options: Readonly<{
    config: Readonly<SessionInspectConfig>;
    timeoutMs: number;
  }>,
): Promise<ClickResult> {
  if (
    options.config.clickSelector !== undefined &&
    options.config.clickSelector !== BROWSER_LOGIN_SELECTORS.continueInBrowser
  ) {
    const target = await $(options.config.clickSelector);
    await target.waitForClickable({ timeout: options.timeoutMs });
    await target.click();
    return { activeState: `clicked:${options.config.clickSelector}` };
  }
  return {
    activeState: "clicked:desktop-continue-browser",
    waitingText: await DesktopStartupChecks.verifySignedOutAction(),
  };
}

async function _runTypeStep(
  options: Readonly<{
    config: Readonly<SessionInspectConfig>;
    timeoutMs: number;
  }>,
): Promise<void> {
  const selector = options.config.typeSelector ?? 'input[name="email"]';
  const input = await $(selector);
  const exists = await input.isExisting();
  if (!exists && options.config.typeSelector === undefined) {
    return;
  }
  await input.waitForDisplayed({ timeout: options.timeoutMs });
  const textToType = options.config.typeText ?? DISPOSABLE_INSPECT_EMAIL;
  await input.click();
  await input.setValue(textToType);
  const value = await input.getValue();
  assert.equal(value, textToType, `Expected typed value in ${selector}`);
}

async function _waitForObservedTextChange(
  options: Readonly<{
    readSelector: string;
    observedBefore: string;
    timeoutMs: number;
  }>,
): Promise<boolean> {
  return browser
    .waitUntil(
      async () => {
        return (
          (await readVisibleText(options.readSelector)) !==
          options.observedBefore
        );
      },
      { timeout: Math.min(options.timeoutMs, 5000), interval: 100 },
    )
    .catch(() => {
      return false;
    });
}

describe("packaged desktop inspect", () => {
  it("renders non-empty visible text, preserves typed input when typing runs, and saves a non-empty inspect screenshot", async () => {
    const timeoutMs = getSessionWaitforTimeoutMs();
    const inspectConfig = getInspectConfigFromEnv();
    await DesktopStartupChecks.waitForDesktopStart();
    await recordSessionPhase({ phase: "ready" });
    const observedBefore = await readVisibleText(inspectConfig.readSelector);
    assert.ok(
      observedBefore.length > 0,
      `Expected non-empty text for selector "${inspectConfig.readSelector}"`,
    );
    await recordSessionPhase({ phase: "interact" });
    const { activeState, waitingText } = await _runClickStep({
      config: inspectConfig,
      timeoutMs,
    });
    const didChangeAfterClick =
      waitingText !== undefined ||
      (await _waitForObservedTextChange({
        readSelector: inspectConfig.readSelector,
        observedBefore,
        timeoutMs,
      }));
    if (
      (inspectConfig.typeSelector !== undefined ||
        inspectConfig.typeText !== undefined) &&
      shouldRunInspectTypeStep(inspectConfig)
    ) {
      await _runTypeStep({ config: inspectConfig, timeoutMs });
    }
    const observedAfter = await readVisibleText(inspectConfig.readSelector);
    const didTextChange =
      didChangeAfterClick || observedAfter !== observedBefore;
    const screenshot = await captureSessionScreenshot(
      inspectConfig.screenshotName,
    );
    assert.ok(
      screenshot.screenshotBytes > 0,
      screenshot.screenshotReason ?? "Expected non-empty inspect screenshot",
    );
    await recordSessionPhase({
      phase: "complete",
      patch: {
        status: "passed",
        activeState,
        observedTextBefore: sanitizeDriverText(observedBefore).slice(0, 250),
        observedText: sanitizeDriverText(waitingText ?? observedAfter).slice(
          0,
          250,
        ),
        didTextChange,
      },
    });
  });
});
