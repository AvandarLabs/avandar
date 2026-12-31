/*
 * Behavioral unit tests for staged Cargo.lock reuse across driver rebuilds.
 */

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  makeDriverLockCacheKey,
  restoreCachedDriverLock,
  saveCachedDriverLock,
} from "../driverFrontendBuildHelpers";
import { DRIVER_CRATE_NAME, DRIVER_CRATE_VERSION } from "../driverStageHelpers";
import { makeTempWorkspace } from "./releaseGuard.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<string> {
  const dir = await makeTempWorkspace("avandar-driver-lock-test-");
  tempDirs.push(dir);
  return dir;
}

async function _writeFiles({
  rootDir,
  files,
}: Readonly<{
  rootDir: string;
  files: Readonly<Record<string, string>>;
}>): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([relPath, content]) => {
      const targetPath = join(rootDir, relPath);
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFile(targetPath, content, "utf8");
    }),
  );
}

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("resolved staged Cargo.lock reuse", () => {
  it("restores byte-identical lockfile for matching inputs and misses when host lock or driver pin changes", async () => {
    const workspace = await _makeWorkspace();
    const stageRootDir = join(workspace, "driver-stage");
    const hostCargoToml = '[dependencies]\ntauri = "=2.11.5"\n';
    const hostCargoLock = 'version = 4\nname = "avandar-desktop"\n';
    const resolvedDriverLock = `${hostCargoLock}\n[[package]]\nname = "tauri-plugin-wdio-webdriver"\nversion = "1.5.1"\n`;

    const lockKey = makeDriverLockCacheKey({
      hostCargoToml,
      hostCargoLock,
      driverCrateName: DRIVER_CRATE_NAME,
      driverCrateVersion: DRIVER_CRATE_VERSION,
    });
    const stage1LockPath = join(workspace, "stage1/Cargo.lock");
    await _writeFiles({
      rootDir: workspace,
      files: { "stage1/Cargo.lock": resolvedDriverLock },
    });
    await saveCachedDriverLock({
      stageRootDir,
      lockKey,
      stageLockPath: stage1LockPath,
    });

    const stage2LockPath = join(workspace, "stage2/Cargo.lock");
    await _writeFiles({
      rootDir: workspace,
      files: { "stage2/Cargo.lock": hostCargoLock },
    });
    const restored = await restoreCachedDriverLock({
      stageRootDir,
      lockKey,
      stageLockPath: stage2LockPath,
    });
    expect(restored).toBe(true);
    expect(await readFile(stage2LockPath, "utf8")).toBe(resolvedDriverLock);

    const changedHostLockKey = makeDriverLockCacheKey({
      hostCargoToml,
      hostCargoLock: `${hostCargoLock}# updated\n`,
      driverCrateName: DRIVER_CRATE_NAME,
      driverCrateVersion: DRIVER_CRATE_VERSION,
    });
    const changedDriverPinKey = makeDriverLockCacheKey({
      hostCargoToml,
      hostCargoLock,
      driverCrateName: DRIVER_CRATE_NAME,
      driverCrateVersion: "=1.6.0",
    });
    const stage3LockPath = join(workspace, "stage3/Cargo.lock");
    await _writeFiles({
      rootDir: workspace,
      files: { "stage3/Cargo.lock": hostCargoLock },
    });
    expect(
      await restoreCachedDriverLock({
        stageRootDir,
        lockKey: changedHostLockKey,
        stageLockPath: stage3LockPath,
      }),
    ).toBe(false);
    expect(
      await restoreCachedDriverLock({
        stageRootDir,
        lockKey: changedDriverPinKey,
        stageLockPath: stage3LockPath,
      }),
    ).toBe(false);
    expect(await readFile(stage3LockPath, "utf8")).toBe(hostCargoLock);
  });
});
