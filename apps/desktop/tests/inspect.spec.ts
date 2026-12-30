/*
 * Interactive desktop inspection spec sharing the embedded WebDriver session.
 * Opens the packaged app, reads visible text, optionally clicks a safe
 * control, types disposable text when an input is present, and saves a PNG.
 */

import assert from "node:assert/strict";
import { $, browser } from "@wdio/globals";
import {
  sanitizeDriverText,
  shouldRunInspectTypeStep,
} from "../scripts/driver/driverEvidenceHelpers";
import {
  captureSessionScreenshot,
  CONTINUE_BROWSER_TESTID,
  detectReachableLaunchState,
  DISPOSABLE_INSPECT_EMAIL,
  findDisplayedElementBySelector,
  findVisibleButtonByText,
  getInspectConfigFromEnv,
  getSessionWaitforTimeoutMs,
  readVisibleText,
  recordSessionPhase,
} from "./driverSessionHelpers";
import type { SessionInspectConfig } from "./driverSessionHelpers";

async function _runClickStep(
  options: Readonly<{
    config: Readonly<SessionInspectConfig>;
    timeoutMs: number;
  }>,
): Promise<string> {
  if (options.config.clickSelector !== undefined) {
    const target = await $(options.config.clickSelector);
    await target.waitForClickable({ timeout: options.timeoutMs });
    await target.click();
    return `clicked:${options.config.clickSelector}`;
  }
  const detected = await detectReachableLaunchState();
  if (detected?.kind === "web-signin") {
    const emailInput = await $(detected.selector);
    await emailInput.waitForClickable({ timeout: options.timeoutMs });
    await emailInput.click();
    return "clicked:web-signin-email";
  }
  if (detected?.kind === "desktop-signed-out") {
    const button =
      (await findDisplayedElementBySelector(CONTINUE_BROWSER_TESTID)) ??
      (await findVisibleButtonByText("continue in your browser"));
    if (button !== undefined) {
      await button.waitForClickable({ timeout: options.timeoutMs });
      await button.click();
      return "clicked:desktop-continue-browser";
    }
  }
  return "opened-readonly";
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
    await browser.waitUntil(
      async () => {
        const bodyText = await readVisibleText("body");
        return bodyText.length > 0;
      },
      {
        timeout: timeoutMs,
        interval: 250,
        timeoutMsg:
          "Timed out waiting for visible content in the desktop window",
      },
    );
    await recordSessionPhase({ phase: "ready" });
    const observedBefore = await readVisibleText(inspectConfig.readSelector);
    assert.ok(
      observedBefore.length > 0,
      `Expected non-empty text for selector "${inspectConfig.readSelector}"`,
    );
    await recordSessionPhase({ phase: "interact" });
    const activeState = await _runClickStep({
      config: inspectConfig,
      timeoutMs,
    });
    const didChangeAfterClick = activeState.startsWith("clicked:")
      ? await _waitForObservedTextChange({
          readSelector: inspectConfig.readSelector,
          observedBefore,
          timeoutMs,
        })
      : false;
    if (shouldRunInspectTypeStep(inspectConfig)) {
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
        observedText: sanitizeDriverText(observedAfter).slice(0, 250),
        didTextChange,
      },
    });
  });
});
