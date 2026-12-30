/* Explicit smoke test for a bundle that serves the web sign-in route. */
import assert from "node:assert/strict";
import { $ } from "@wdio/globals";
import { sanitizeDriverText } from "../scripts/driver/driverEvidenceHelpers";
import {
  captureSessionScreenshot,
  DISPOSABLE_CHECK_EMAIL,
  getSessionWaitforTimeoutMs,
  isSelectorFocused,
  readVisibleText,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";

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
    observedText: sanitizeDriverText(headingText).slice(0, 200),
  };
}

describe("packaged web sign-in", () => {
  it("keeps disposable text in the email field without submitting it", async () => {
    const timeoutMs = getSessionWaitforTimeoutMs();
    const selector = 'input[name="email"]';
    await $(selector).waitForDisplayed({ timeout: timeoutMs });
    await recordSessionPhase({ phase: "ready" });
    const result = await _exerciseWebSignInRoute({ selector, timeoutMs });
    assert.ok(
      (await captureSessionScreenshot("web-signin.png")).screenshotBytes > 0,
    );
    await recordSessionPhase({
      phase: "complete",
      patch: { ...result, status: "passed" },
    });
  });
});
