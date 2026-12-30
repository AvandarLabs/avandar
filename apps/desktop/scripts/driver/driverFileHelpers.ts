/*
 * Filesystem staging, deterministic tree hashing, and subprocess helpers
 * shared by the desktop driver builder and release guard.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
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
const CHILD_EXIT_GRACE_MS = 2000;
const SIGKILL_FALLBACK_MS = 1000;

function _tryKillChild(
  options: Readonly<{
    child: ReturnType<typeof spawn>;
    signal: NodeJS.Signals;
  }>,
): boolean {
  try {
    return options.child.kill(options.signal);
  } catch {
    return false;
  }
}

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

/** Returns true when `candidatePath` stays strictly inside `parentDir`. */
export function isPathWithinDirectory(
  options: Readonly<{
    parentDir: string;
    candidatePath: string;
  }>,
): boolean {
  const rel = relative(
    resolve(options.parentDir),
    resolve(options.candidatePath),
  );
  return rel.length > 0 && !rel.startsWith("..") && !isAbsolute(rel);
}

/** Allocates an ephemeral free loopback TCP port on `127.0.0.1`. */
export async function allocateFreeLoopbackPort(): Promise<number> {
  return new Promise<number>((resolvePromise, rejectPromise) => {
    const server = createServer();
    server.once("error", (error) => {
      rejectPromise(error);
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        server.close(() => {
          rejectPromise(new Error("Unable to allocate a free loopback port"));
        });
        return;
      }
      const { port } = address;
      server.close((closeError) => {
        if (closeError !== undefined) {
          rejectPromise(closeError);
          return;
        }
        resolvePromise(port);
      });
    });
  });
}

/** Returns true when `127.0.0.1:<port>` accepts a TCP connection. */
export async function isLoopbackPortAccepting(port: number): Promise<boolean> {
  return new Promise<boolean>((resolvePromise) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    const finish = (accepted: boolean): void => {
      socket.removeAllListeners();
      socket.destroy();
      resolvePromise(accepted);
    };
    socket.setTimeout(150, () => {
      finish(false);
    });
    socket.once("connect", () => {
      finish(true);
    });
    socket.once("error", () => {
      finish(false);
    });
  });
}

/** Terminates a spawned child process cleanly without hanging on spawn fail. */
export async function terminateChildProcess(
  child: ReturnType<typeof spawn>,
): Promise<void> {
  if (
    child.pid === undefined ||
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return;
  }
  await new Promise<void>((resolvePromise) => {
    let settled = false;
    // `finish` may run before either timer exists, so both live in a list.
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const finish = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      timers.forEach((timer) => {
        clearTimeout(timer);
      });
      child.off("exit", finish);
      child.off("close", finish);
      resolvePromise();
    };
    child.once("exit", finish);
    child.once("close", finish);
    if (!_tryKillChild({ child, signal: "SIGTERM" })) {
      finish();
      return;
    }
    const killTimer = setTimeout(() => {
      if (!_tryKillChild({ child, signal: "SIGKILL" })) {
        finish();
        return;
      }
      timers.push(setTimeout(finish, SIGKILL_FALLBACK_MS));
    }, CHILD_EXIT_GRACE_MS);
    timers.push(killTimer);
  });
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

/**
 * Returns true when `moduleUrl` is the directly invoked CLI entrypoint in
 * `process.argv[1]`. Used by desktop CLI scripts (`checkDesktop`,
 * `buildDriver`, `runApp`) so importing them in tests does not auto-run their
 * CLI mains.
 */
export function isDirectCliExecution(moduleUrl: string): boolean {
  const entry = process.argv[1];
  if (entry === undefined || entry.length === 0) {
    return false;
  }
  try {
    return realpathSync(fileURLToPath(moduleUrl)) === realpathSync(entry);
  } catch {
    return moduleUrl === pathToFileURL(resolve(entry)).href;
  }
}
