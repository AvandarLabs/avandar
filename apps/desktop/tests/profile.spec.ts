/*
 * The native fixture and WebdriverIO share only an isolated run directory.
 * Read the actual published bytes and events before that directory is removed.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { $, browser } from "@wdio/globals";
import { DRIVER_RUN_ENV } from "../scripts/driver/driverEvidenceHelpers";
import {
  captureSessionScreenshot,
  getSessionWaitforTimeoutMs,
  readVisibleText,
  recordSessionPhase,
  waitForDesktopStart,
  verifySignedOutAction,
} from "./driverSessionHelpers";

const SIGNALS = [
  "start",
  "foreground",
  "wake",
  "network",
  "beforeClose",
  "beforeUpdate",
];
const HOME_DIR = process.env[DRIVER_RUN_ENV.userDir] ?? "";
const SCENARIO = process.env.AVANDAR_DRIVER_SCENARIO ?? "profile";

async function _waitForFile(
  options: Readonly<{ name: string; timeout?: number }>,
): Promise<string> {
  const timeout = options.timeout ?? 5000;
  const path = join(HOME_DIR, options.name);
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) {
    await wait(40);
  }
  assert.ok(
    existsSync(path),
    `The native fixture did not report ${options.name}`,
  );
  return readFile(path, "utf8");
}

async function _checkProfiles(): Promise<void> {
  const project = join(
    HOME_DIR,
    "Library/Application Support/com.avandarlabs.desktop.test",
    "profiles.noindex",
    "00000000-0000-0000-0000-000000000001",
  );
  const first = join(project, "00000000-0000-0000-0000-000000000002");
  const second = join(project, "00000000-0000-0000-0000-000000000003");
  assert.equal(await _waitForFile({ name: "profile-open" }), "exclusive");
  for (const folder of [first, second]) {
    const metadata = await stat(folder);
    assert.equal(metadata.uid, process.getuid?.());
    assert.equal(metadata.mode & 0o777, 0o700);
    const backup = spawnSync("/usr/bin/tmutil", ["isexcluded", folder], {
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(backup.status, 0);
    assert.ok(
      backup.stdout.includes("[Excluded]"),
      "Profile must be excluded from backup",
    );
  }
  assert.deepEqual(await readdir(join(second, "workspaces")), []);
  const workspace = join(
    first,
    "workspaces",
    "00000000-0000-0000-0000-000000000004",
  );
  const published = await readdir(workspace);
  assert.equal(published.length, 1);
  const file = join(workspace, published[0] ?? "");
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.equal(await readFile(file, "utf8"), "synthetic profile");
}

function _readIndependentSignals(): string[] {
  const binary =
    process.env.AVANDAR_SIGNAL_HOST ??
    resolve("../../packages/shared/sync/test-host/target/debug/sync-test-host");
  // spawnSync writes the complete array and closes the child's stdin.
  const host = spawnSync(binary, ["--signals-stdio"], {
    input: JSON.stringify(SIGNALS),
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(
    host.status,
    0,
    "Build the standalone sync-test-host and set AVANDAR_SIGNAL_HOST",
  );
  assert.equal(host.stderr, "");
  const independent = JSON.parse(host.stdout) as string[];
  assert.deepEqual(independent, SIGNALS);
  return independent;
}

async function _compareSignals(): Promise<string> {
  const independent = _readIndependentSignals();
  await writeFile(join(HOME_DIR, "sample-signals"), "");
  const observed = JSON.parse(
    await _waitForFile({ name: "signals.json" }),
  ) as Array<{
    kind: string;
    seq: number;
  }>;
  const app = observed.map((event) => {
    return event.kind;
  });
  assert.deepEqual(app, independent);
  const sequence = observed.map((event) => {
    return event.seq;
  });
  assert.ok(
    sequence.every((value, index) => {
      return value > (sequence[index - 1] ?? 0);
    }),
  );
  assert.equal(
    Number(sequence[3]) - Number(sequence[2]),
    2,
    "Wake duplicate coalesced",
  );
  assert.equal(
    Number(sequence[4]) - Number(sequence[3]),
    2,
    "Network duplicate coalesced",
  );
  return JSON.stringify({ app, sequence, independent });
}

async function _verifyDelay(): Promise<number> {
  const [scenario, pidText] = (
    await _waitForFile({ name: "delay-started" })
  ).split(" ");
  assert.equal(scenario, SCENARIO);
  const pid = Number(pidText);
  assert.ok(Number.isSafeInteger(pid) && pid > 0);
  process.kill(pid, 0);
  const body = await readVisibleText("body");
  assert.match(body, /Local storage\s*Ready/);
  assert.match(body, /Local query engine\s*Starting/);
  await verifySignedOutAction();
  return pid;
}

type DeleteSessionOverwrite = {
  overwriteCommand: (
    name: "deleteSession",
    callback: (deleteSession: () => Promise<unknown>) => Promise<unknown>,
  ) => void;
};

function _overwriteDeleteSession(
  callback: (deleteSession: () => Promise<unknown>) => Promise<unknown>,
): void {
  const sessionBrowser = browser as DeleteSessionOverwrite;
  sessionBrowser.overwriteCommand("deleteSession", callback);
}

async function _quitDuringDelay(pid: number): Promise<string> {
  const start = Date.now();
  await writeFile(join(HOME_DIR, "request-quit"), "");
  assert.equal(
    await _waitForFile({ name: "quit-complete", timeout: 2500 }),
    "beforeClose",
  );
  const exited = (): boolean => {
    try {
      process.kill(pid, 0);
      return false;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ESRCH") {
        return true;
      }
      throw error;
    }
  };
  while (!exited() && Date.now() - start < 2500) {
    await wait(25);
  }
  const duration = Date.now() - start;
  assert.ok(
    exited() &&
      duration < 2500 &&
      !existsSync(join(HOME_DIR, "delay-complete")),
  );
  return `${SCENARIO} quit after ${duration}ms while the ten-second launch was pending`;
}

describe("packaged native profile", () => {
  it("keeps private files and the active signal subscription on the native lease", async () => {
    assert.ok(HOME_DIR);
    const startup = await waitForDesktopStart();
    await recordSessionPhase({
      phase: "ready",
      patch: { observedTextBefore: startup },
    });
    await _checkProfiles();
    await recordSessionPhase({ phase: "interact" });
    if (SCENARIO === "slow-retry") {
      const retry = await $('[role="alert"] button');
      await retry.waitForClickable({ timeout: getSessionWaitforTimeoutMs() });
      assert.equal(await retry.getText(), "Retry");
      await retry.click();
    }
    const screenshot = await captureSessionScreenshot("profile.png");
    assert.ok(screenshot.screenshotBytes > 0);
    if (SCENARIO === "slow-start" || SCENARIO === "slow-retry") {
      const pid = await _verifyDelay();
      // Quit terminates the embedded server. Let WDIO close its real session
      // first and require the process to exit before marking the run complete.
      _overwriteDeleteSession(async (deleteSession) => {
        const result = await deleteSession();
        const observedText = await _quitDuringDelay(pid);
        await recordSessionPhase({
          phase: "complete",
          patch: { status: "passed", activeState: SCENARIO, observedText },
        });
        return result;
      });
      return;
    }
    const observedText =
      SCENARIO === "wake"
        ? await _waitForFile({ name: "system-wake", timeout: 120000 })
        : await _compareSignals();
    if (SCENARIO === "wake") {
      assert.equal(observedText, "1");
    }
    await recordSessionPhase({
      phase: "complete",
      patch: { status: "passed", activeState: SCENARIO, observedText },
    });
  });
});
