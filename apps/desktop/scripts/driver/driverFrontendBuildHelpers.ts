/*
 * In-process frontend build deduplication and resolved staged `Cargo.lock`
 * reuse helpers for desktop driver builds.
 */

import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { runCheckedCommand } from "./driverFileHelpers";

type CachedFrontendBuild = {
  fingerprint: string;
  promise: Promise<void>;
};

const frontendBuildCache = new Map<string, CachedFrontendBuild>();

function _makeFrontendBuildFingerprint(
  options: Readonly<{
    command: string;
    cwd: string;
    env: NodeJS.ProcessEnv;
    frontendDistDir: string;
  }>,
): string {
  const sortedEnv = Object.entries(options.env)
    .filter((entry): entry is [string, string] => {
      return entry[1] !== undefined;
    })
    .sort(([left], [right]) => {
      return left.localeCompare(right);
    });
  const payload = JSON.stringify({
    command: options.command,
    cwd: resolve(options.cwd),
    frontendDistDir: resolve(options.frontendDistDir),
    env: sortedEnv,
  });
  return createHash("sha256").update(payload).digest("hex");
}

function _getResolvedLockPath(
  options: Readonly<{ stageRootDir: string; lockKey: string }>,
): string {
  return join(
    options.stageRootDir,
    "resolved-locks",
    `${options.lockKey}.Cargo.lock`,
  );
}

type RunDeduplicatedFrontendBuildOptions = {
  command: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
  frontendDistDir: string;
  forceRebuild?: boolean;
  runCommand?: typeof runCheckedCommand;
};

/**
 * Runs a frontend build once per process for identical command, cwd, env, and
 * output directory, reusing the completed build across sibling target launches.
 */
export function runDeduplicatedFrontendBuild(
  options: Readonly<RunDeduplicatedFrontendBuildOptions>,
): Promise<void> {
  const distKey = resolve(options.frontendDistDir);
  const fingerprint = _makeFrontendBuildFingerprint(options);
  if (options.forceRebuild !== true) {
    const cached = frontendBuildCache.get(distKey);
    if (cached !== undefined && cached.fingerprint === fingerprint) {
      return cached.promise;
    }
  }
  const run = options.runCommand ?? runCheckedCommand;
  const trackedPromise = run({
    command: options.command,
    args: [],
    cwd: options.cwd,
    env: options.env,
    useShell: true,
  }).catch((error: unknown) => {
    if (frontendBuildCache.get(distKey)?.promise === trackedPromise) {
      frontendBuildCache.delete(distKey);
    }
    throw error;
  });
  frontendBuildCache.set(distKey, { fingerprint, promise: trackedPromise });
  return trackedPromise;
}

/**
 * Clears the cached frontend build entry for a specific output directory.
 * Called by `releaseGuard` around pristine release frontend builds so release
 * stand-in URLs do not poison driver builds.
 */
export function invalidateFrontendBuildCache(frontendDistDir: string): void {
  frontendBuildCache.delete(resolve(frontendDistDir));
}

/** Clears all in-process frontend build cache entries (used by tests). */
export function resetFrontendBuildCache(): void {
  frontendBuildCache.clear();
}

/** Computes a deterministic key for a resolved staged driver `Cargo.lock`. */
export function makeDriverLockCacheKey(
  options: Readonly<{
    hostCargoToml: string;
    hostCargoLock: string;
    driverCrateName: string;
    driverCrateVersion: string;
  }>,
): string {
  const payload = JSON.stringify({
    hostCargoToml: options.hostCargoToml,
    hostCargoLock: options.hostCargoLock,
    driverCrateName: options.driverCrateName,
    driverCrateVersion: options.driverCrateVersion,
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, 24);
}

/** Reads host Cargo manifest/lock and computes the driver lock cache key. */
export async function makeDriverLockCacheKeyFromHost(
  options: Readonly<{
    hostSrcTauriDir: string;
    driverCrateName: string;
    driverCrateVersion: string;
  }>,
): Promise<string> {
  const [hostCargoToml, hostCargoLock] = await Promise.all([
    readFile(join(options.hostSrcTauriDir, "Cargo.toml"), "utf8"),
    readFile(join(options.hostSrcTauriDir, "Cargo.lock"), "utf8"),
  ]);
  return makeDriverLockCacheKey({
    hostCargoToml,
    hostCargoLock,
    driverCrateName: options.driverCrateName,
    driverCrateVersion: options.driverCrateVersion,
  });
}

/** Restores a previously resolved staged `Cargo.lock` when inputs match. */
export async function restoreCachedDriverLock(
  options: Readonly<{
    stageRootDir: string;
    lockKey: string;
    stageLockPath: string;
  }>,
): Promise<boolean> {
  const cachedPath = _getResolvedLockPath(options);
  try {
    await mkdir(dirname(options.stageLockPath), { recursive: true });
    await copyFile(cachedPath, options.stageLockPath);
    return true;
  } catch {
    return false;
  }
}

/** Atomically saves a resolved staged `Cargo.lock` for future rebuild reuse. */
export async function saveCachedDriverLock(
  options: Readonly<{
    stageRootDir: string;
    lockKey: string;
    stageLockPath: string;
  }>,
): Promise<void> {
  const targetPath = _getResolvedLockPath(options);
  const locksDir = dirname(targetPath);
  await mkdir(locksDir, { recursive: true });
  const tempPath = join(
    locksDir,
    `.${options.lockKey}.${process.pid}.${randomUUID()}.tmp`,
  );
  await copyFile(options.stageLockPath, tempPath);
  await rename(tempPath, targetPath);
}
