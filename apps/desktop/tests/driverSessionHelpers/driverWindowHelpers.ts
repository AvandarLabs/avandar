/*
 * What the specs do with the window of the packaged app and check about it. The
 * native fixture of a driver build works together with these helpers through
 * files in the run folder.
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { browser } from "@wdio/globals";
import { DRIVER_RUN_ENV } from "../../scripts/driver/driverEvidenceHelpers";
import { waitUntil } from "./driverAppHelpers";

/** The request of the spec, and the two answers of the native fixture. */
const MINIMIZE_FILES = {
  request: "request-minimize",
  minimized: "minimized",
  restored: "focused",
} as const;

const execFileAsync = promisify(execFile);

function _getMinimizeFilePath(file: keyof typeof MINIMIZE_FILES): string {
  return join(process.env[DRIVER_RUN_ENV.userDir] ?? "", MINIMIZE_FILES[file]);
}

/** Fails unless exactly one process of the app shows exactly one window. */
export async function assertOneAppWindow(): Promise<void> {
  const { stdout } = await execFileAsync("/bin/ps", ["-axwwo", "comm="]);
  const processes = stdout.split("\n").filter((command) => {
    return command === process.env[DRIVER_RUN_ENV.binaryPath];
  });
  assert.equal(processes.length, 1, "Exactly one app process must run");
  assert.equal((await browser.getWindowHandles()).length, 1);
}

/** Fails when the window of an app that has just started is minimized. */
export async function assertWindowNotMinimized(): Promise<void> {
  assert.ok(
    !existsSync(_getMinimizeFilePath("minimized")),
    "The app must not minimize its window at a start",
  );
  await waitUntil({
    isDone: () => {
      return browser.execute(() => {
        return document.visibilityState === "visible";
      });
    },
    failure: "The window must be visible and uncovered after a start",
  });
}

/**
 * Minimizes the window. The run folder must be that of a spec for which the
 * native fixture watches the focus.
 */
export async function minimizeWindow(): Promise<void> {
  await writeFile(_getMinimizeFilePath("request"), "");
  await waitUntil({
    isDone: () => {
      return existsSync(_getMinimizeFilePath("minimized"));
    },
    failure: "The window did not minimize",
  });
}

/**
 * Waits until the window that `minimizeWindow` minimized has the focus, and
 * takes the request back.
 */
export async function waitForRestoredWindow(): Promise<void> {
  await waitUntil({
    isDone: () => {
      return existsSync(_getMinimizeFilePath("restored"));
    },
    failure: "The minimized window did not come forward",
  });
  // A later start in the same run folder must not minimize its window.
  await Promise.all(
    (["request", "minimized", "restored"] as const).map((file) => {
      return rm(_getMinimizeFilePath(file));
    }),
  );
}
