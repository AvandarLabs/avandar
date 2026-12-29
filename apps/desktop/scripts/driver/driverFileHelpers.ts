/*
 * Filesystem staging, deterministic tree hashing, and subprocess helpers
 * shared by the desktop driver builder and release guard.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
} from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import type {
  DriverBuildFlavor,
  DriverTargetTriple,
} from "./driverStageHelpers";

/** Resolved directories used to stage and cache one driver build slice. */
export type DriverStagePaths = {
  repoRoot: string;
  desktopDir: string;
  hostSrcTauriDir: string;
  stageRootDir: string;
  stageProjectDir: string;
  stageSrcTauriDir: string;
  cargoTargetDir: string;
  cacheMetaPath: string;
};

/** Options passed to `runCheckedCommand` for child process execution. */
export type CheckedCommandOptions = {
  command: string;
  args: readonly string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  useShell?: boolean;
};

const STAGE_COPY_EXCLUDES = new Set(["target", "gen"]);

async function _collectSortedFiles(
  options: Readonly<{
    baseDir: string;
    currentDir: string;
    excludeNames: ReadonlySet<string>;
  }>,
): Promise<string[]> {
  const entries = await readdir(options.currentDir, { withFileTypes: true });
  const sorted = [...entries].sort((left, right) => {
    return left.name.localeCompare(right.name);
  });
  const nested = await Promise.all(
    sorted
      .filter((entry) => {
        return !options.excludeNames.has(entry.name);
      })
      .map(async (entry) => {
        const fullPath = join(options.currentDir, entry.name);
        if (entry.isDirectory()) {
          return _collectSortedFiles({
            baseDir: options.baseDir,
            currentDir: fullPath,
            excludeNames: options.excludeNames,
          });
        }
        if (entry.isFile()) {
          return [relative(options.baseDir, fullPath)];
        }
        return [];
      }),
  );
  return nested.flat();
}

async function _copyTreeRecursive(
  options: Readonly<{
    sourceDir: string;
    destinationDir: string;
  }>,
): Promise<void> {
  await mkdir(options.destinationDir, { recursive: true });
  const entries = await readdir(options.sourceDir, { withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => {
        return !STAGE_COPY_EXCLUDES.has(entry.name);
      })
      .map(async (entry) => {
        const sourcePath = join(options.sourceDir, entry.name);
        const destPath = join(options.destinationDir, entry.name);
        if (entry.isDirectory()) {
          await _copyTreeRecursive({
            sourceDir: sourcePath,
            destinationDir: destPath,
          });
          return;
        }
        if (entry.isFile()) {
          await copyFile(sourcePath, destPath);
        }
      }),
  );
}

/** Computes gitignored staging and Cargo target paths for one driver slice. */
export function getDriverStagePaths(
  options: Readonly<{
    repoRoot: string;
    target: DriverTargetTriple;
    flavor: DriverBuildFlavor;
  }>,
): DriverStagePaths {
  const desktopDir = resolve(options.repoRoot, "apps/desktop");
  const hostSrcTauriDir = resolve(desktopDir, "src-tauri");
  const stageRootDir = resolve(desktopDir, "build/driver-stage");
  const stageProjectDir = resolve(stageRootDir, options.flavor, options.target);
  const stageSrcTauriDir = resolve(stageProjectDir, "src-tauri");
  const cargoTargetDir = resolve(
    desktopDir,
    "build/driver-target",
    options.flavor,
    options.target,
  );
  const cacheMetaPath = resolve(stageProjectDir, "cache-meta.json");
  return {
    repoRoot: options.repoRoot,
    desktopDir,
    hostSrcTauriDir,
    stageRootDir,
    stageProjectDir,
    stageSrcTauriDir,
    cargoTargetDir,
    cacheMetaPath,
  };
}

/** Copies host `src-tauri` files while excluding `target/` and `gen/`. */
export async function copyHostTreeForStage(
  options: Readonly<{
    hostSrcTauriDir: string;
    stageSrcTauriDir: string;
  }>,
): Promise<void> {
  await rm(options.stageSrcTauriDir, { recursive: true, force: true });
  await _copyTreeRecursive({
    sourceDir: options.hostSrcTauriDir,
    destinationDir: options.stageSrcTauriDir,
  });
}

/** Returns the SHA-256 hex digest of a file's bytes. */
export async function hashFileContents(filePath: string): Promise<string> {
  const bytes = await readFile(filePath);
  return createHash("sha256").update(bytes).digest("hex");
}

/** Computes a deterministic SHA-256 digest over all non-excluded tree files. */
export async function hashDirectoryTree(
  options: Readonly<{
    rootDir: string;
    excludeNames: readonly string[];
  }>,
): Promise<string> {
  const rootStats = await stat(options.rootDir);
  if (!rootStats.isDirectory()) {
    throw new Error(`Expected directory at ${options.rootDir}`);
  }
  const relativeFiles = await _collectSortedFiles({
    baseDir: options.rootDir,
    currentDir: options.rootDir,
    excludeNames: new Set(options.excludeNames),
  });
  const fileDigests = await Promise.all(
    relativeFiles.map(async (relPath) => {
      const fileDigest = await hashFileContents(join(options.rootDir, relPath));
      return `${relPath}:${fileDigest}`;
    }),
  );
  const treeHash = createHash("sha256");
  fileDigests.forEach((entry) => {
    treeHash.update(entry);
    treeHash.update("\n");
  });
  return treeHash.digest("hex");
}

/** Runs a child command with inherited stdio and rejects on non-zero exit. */
export async function runCheckedCommand(
  options: Readonly<CheckedCommandOptions>,
): Promise<void> {
  await new Promise<void>((resolvePromise, rejectPromise) => {
    const child = spawn(options.command, [...options.args], {
      cwd: options.cwd,
      env: options.env,
      shell: options.useShell ?? false,
      stdio: "inherit",
    });
    child.once("error", (error) => {
      rejectPromise(error);
    });
    child.once("exit", (code, signal) => {
      if (code === 0) {
        resolvePromise();
        return;
      }
      rejectPromise(
        new Error(
          `Command failed (${options.command}): exit=${String(code)} signal=${String(signal)}`,
        ),
      );
    });
  });
}
