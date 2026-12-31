/* Tests how a spec asks the native fixture to minimize the window. */

import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DRIVER_RUN_ENV } from "../../scripts/driver/driverEvidenceHelpers";
import {
  assertWindowNotMinimized,
  minimizeWindow,
  waitForRestoredWindow,
} from "./driverWindowHelpers";

const { execute } = vi.hoisted(() => {
  return { execute: vi.fn() };
});

vi.mock("@wdio/globals", () => {
  return { browser: { execute }, $: vi.fn(), $$: vi.fn() };
});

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

it("fails when a started app has minimized its own window", async () => {
  await writeFile(join(runFolder, "minimized"), "");
  await expect(assertWindowNotMinimized()).rejects.toThrow(
    /must not minimize its window/,
  );
});
