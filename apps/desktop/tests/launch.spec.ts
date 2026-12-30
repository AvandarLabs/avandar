/* Verify the signed-out desktop shell in one live packaged process. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { $, browser } from "@wdio/globals";
import { DRIVER_RUN_ENV } from "../scripts/driver/driverEvidenceHelpers";
import { makeIsolatedUserHomeEnv } from "../scripts/driver/driverIsolationHelpers";
import {
  DesktopStartupChecks,
  captureSessionScreenshot,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";

async function _verifySecondLaunch(): Promise<void> {
  const userDir = process.env[DRIVER_RUN_ENV.userDir];
  const executable = process.env[DRIVER_RUN_ENV.binaryPath];
  assert.ok(userDir && executable);
  const original = await browser.getWindowHandle();
  await writeFile(join(userDir, "request-minimize"), "");
  await browser.waitUntil(
    async () => {
      return existsSync(join(userDir, "minimized"));
    },
    {
      timeout: 5000,
      timeoutMsg: "The original native window did not minimize",
    },
  );
  const second = spawnSync(executable, [], {
    env: makeIsolatedUserHomeEnv({ userDir }),
    stdio: "ignore",
    timeout: 5000,
  });
  assert.equal(second.status, 0, "Second instance must forward and exit");
  await browser.waitUntil(
    async () => {
      return existsSync(join(userDir, "focused"));
    },
    {
      timeout: 5000,
      timeoutMsg: "Second launch did not restore native focus",
    },
  );
  assert.equal(await browser.getWindowHandle(), original);
}

describe("packaged desktop launch", () => {
  it("restores the original signed-out window and explains browser sign-in without a failed part", async () => {
    const startup = await DesktopStartupChecks.waitForDesktopStart();
    await recordSessionPhase({
      phase: "ready",
      patch: { observedTextBefore: startup },
    });
    await recordSessionPhase({ phase: "interact" });
    assert.equal(
      await $('[role="alert"]').isExisting(),
      false,
      "Unexpected failed-part alert",
    );
    await _verifySecondLaunch();
    const explanation = await DesktopStartupChecks.verifySignedOutAction();
    const screenshot = await captureSessionScreenshot("launch.png");
    assert.ok(screenshot.screenshotBytes > 0, screenshot.screenshotReason);
    await recordSessionPhase({
      phase: "complete",
      patch: {
        status: "passed",
        activeState: "desktop-signed-out",
        observedText: explanation,
      },
    });
  });
});
