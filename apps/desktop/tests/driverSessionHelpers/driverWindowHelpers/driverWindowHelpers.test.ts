/* Tests how a spec asks the native fixture to minimize the window. */

import { spawn } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DRIVER_RUN_ENV } from "../../../scripts/driver/driverEvidenceHelpers";
import {
  assertWindowNotMinimized,
  minimizeWindow,
  waitForRestoredWindow,
} from "./driverWindowHelpers";

const { execute, getAppPid } = vi.hoisted(() => {
  return { execute: vi.fn(), getAppPid: vi.fn() };
});

vi.mock("../../../scripts/driver/driverRunHelpers", () => {
  return { getIncumbentPidFromExecutablePath: getAppPid };
});

vi.mock("@wdio/globals", () => {
  return { browser: { execute }, $: vi.fn(), $$: vi.fn() };
});

/** Ends like the app does when a spec asks it to quit. */
const QUITTING_APP = `
  const { existsSync } = require("node:fs");
  setInterval(() => existsSync(process.argv[1]) && process.exit(), 20);
`;

let runFolder = "";

beforeEach(async () => {
  runFolder = await mkdtemp(join(tmpdir(), "avandar-window-helpers-test-"));
  vi.stubEnv(DRIVER_RUN_ENV.userDir, runFolder);
  execute.mockResolvedValue(true);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(runFolder, { recursive: true, force: true });
});

it("leaves no request to minimize for the next start of the app", async () => {
  // The native fixture has already answered.
  await writeFile(join(runFolder, "minimized"), "");
  await writeFile(join(runFolder, "focused"), "");
  await minimizeWindow();
  await waitForRestoredWindow();
  expect(await readdir(runFolder)).toEqual([]);
  await expect(assertWindowNotMinimized()).resolves.toBeUndefined();
});

it("leaves no request to minimize after a quit, when the window never came forward", async () => {
  const app = spawn(process.execPath, [
    "-e",
    QUITTING_APP,
    join(runFolder, "request-quit"),
  ]);
  getAppPid.mockResolvedValue(app.pid);
  await writeFile(join(runFolder, "minimized"), "");
  await minimizeWindow();
  // The helpers read the run folder once, when they load.
  vi.resetModules();
  const { quitApp } = await import("../driverAppHelpers");
  await quitApp();
  expect(await readdir(runFolder)).toEqual([]);
});

it("fails when a started app has minimized its own window", async () => {
  await writeFile(join(runFolder, "minimized"), "");
  await expect(assertWindowNotMinimized()).rejects.toThrow(
    /must not minimize its window/,
  );
});
