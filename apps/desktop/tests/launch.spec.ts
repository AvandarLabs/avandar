/* Verify the signed-out desktop shell in one live packaged process. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { browser } from "@wdio/globals";
import { DRIVER_RUN_ENV } from "../scripts/driver/driverEvidenceHelpers";
import { makeIsolatedUserHomeEnv } from "../scripts/driver/driverIsolationHelpers";
import {
  DesktopStartupChecks,
  assertNoAlert,
  captureSessionScreenshot,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";
import {
  minimizeWindow,
  waitForRestoredWindow,
} from "./driverSessionHelpers/driverWindowHelpers/driverWindowHelpers";

async function _verifySecondLaunch(): Promise<void> {
  const userDir = process.env[DRIVER_RUN_ENV.userDir];
  const executable = process.env[DRIVER_RUN_ENV.binaryPath];
  assert.ok(userDir && executable);
  const original = await browser.getWindowHandle();
  await minimizeWindow();
  const second = spawnSync(executable, [], {
    env: makeIsolatedUserHomeEnv({ userDir }),
    stdio: "ignore",
    timeout: 5000,
  });
  assert.equal(second.status, 0, "Second instance must forward and exit");
  await waitForRestoredWindow();
  assert.equal(await browser.getWindowHandle(), original);
}

describe("packaged desktop launch", () => {
  it("restores the original signed-out window, and starts and cancels a browser sign-in without a failed part", async () => {
    const startup = await DesktopStartupChecks.waitForDesktopStart();
    await recordSessionPhase({
      phase: "ready",
      patch: { observedTextBefore: startup },
    });
    await recordSessionPhase({ phase: "interact" });
    await assertNoAlert();
    await _verifySecondLaunch();
    const waitingText = await DesktopStartupChecks.verifySignedOutAction();
    const screenshot = await captureSessionScreenshot("launch.png");
    assert.ok(screenshot.screenshotBytes > 0, screenshot.screenshotReason);
    await recordSessionPhase({
      phase: "complete",
      patch: {
        status: "passed",
        activeState: "desktop-signed-out",
        observedText: waitingText,
      },
    });
  });
});
