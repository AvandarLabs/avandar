/*
 * Bounded runner execution and scoped process-group cleanup helpers for the
 * desktop driver runner.
 */

import { execFile, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { lstat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
import { terminateChildProcess } from "./driverFileHelpers";
import { makeTailByteCapture } from "./driverLogCaptureHelpers";
import { parseAndInspectInfoPlist } from "./releasePlistHelpers";
import type { TailByteCapture } from "./driverLogCaptureHelpers";
import type { ChildProcess } from "node:child_process";

/** Outcome of a bounded driver runner subprocess invocation. */
export type RunnerOutcome = {
  exitCode: number;
  timedOut: boolean;
  spawnError?: string;
  stdoutText: string;
  stderrText: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
};

/** Options controlling bounded execution of the desktop WDIO runner process. */
export type BoundedRunnerOptions = {
  command: string;
  args: readonly string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  runTimeoutMs: number;
  detached: boolean;
  onChildCreated?: (child: ChildProcess) => void;
  onChildSpawned?: (pid: number | undefined) => void;
};

type AwaitRunnerOutcomeOptions = {
  child: ChildProcess;
  runTimeoutMs: number;
  stdoutCapture: TailByteCapture;
  stderrCapture: TailByteCapture;
};

type RunnerExitResult = Pick<
  RunnerOutcome,
  "exitCode" | "timedOut" | "spawnError"
>;

const GROUP_EXIT_GRACE_MS = 1500;
const GROUP_KILL_WAIT_MS = 500;
const EXIT_STDIO_DRAIN_MS = 200;
const MAX_CAPTURED_STREAM_BYTES = 131072;
const TIMEOUT_EXIT_CODE = 124;

function _trySignalGroup(
  options: Readonly<{ pgid: number; signal: NodeJS.Signals | 0 }>,
): boolean {
  try {
    process.kill(-options.pgid, options.signal);
    return true;
  } catch {
    return false;
  }
}

async function _waitForGroupExit(
  options: Readonly<{ pgid: number; timeoutMs: number }>,
): Promise<boolean> {
  const deadline = Date.now() + options.timeoutMs;
  const poll = async (): Promise<boolean> => {
    if (!_trySignalGroup({ pgid: options.pgid, signal: 0 })) {
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await new Promise<void>((resolvePromise) => {
      setTimeout(resolvePromise, 40);
    });
    return poll();
  };
  return poll();
}

function _normalizeExitCode(
  options: Readonly<{
    code: number | undefined;
    signal: NodeJS.Signals | undefined;
  }>,
): number {
  const normalized = options.code ?? 1;
  return options.signal !== undefined && normalized === 0 ? 1 : normalized;
}

function _attachOutputStreams(child: ChildProcess): {
  stdoutCapture: TailByteCapture;
  stderrCapture: TailByteCapture;
} {
  const stdoutCapture = makeTailByteCapture(MAX_CAPTURED_STREAM_BYTES);
  const stderrCapture = makeTailByteCapture(MAX_CAPTURED_STREAM_BYTES);
  child.stdout?.on("data", (chunk: Buffer) => {
    stdoutCapture.push(chunk);
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    stderrCapture.push(chunk);
  });
  return { stdoutCapture, stderrCapture };
}

function _buildRunnerOutcome(
  options: Readonly<{
    result: Readonly<RunnerExitResult>;
    output: Readonly<AwaitRunnerOutcomeOptions>;
  }>,
): RunnerOutcome {
  const stdout = options.output.stdoutCapture.finalizeUtf8();
  const stderr = options.output.stderrCapture.finalizeUtf8();
  return {
    ...options.result,
    stdoutText: stdout.text,
    stderrText: stderr.text,
    stdoutTruncated: stdout.truncated,
    stderrTruncated: stderr.truncated,
  };
}

function _watchChildSettlement(
  options: Readonly<{
    child: ChildProcess;
    onSettled: (result: Readonly<RunnerExitResult>) => void;
  }>,
): void {
  options.child.once("error", (error) => {
    options.onSettled({
      exitCode: 1,
      timedOut: false,
      spawnError: error.message,
    });
  });
  options.child.once("close", (code, signal) => {
    options.onSettled({
      exitCode: _normalizeExitCode({
        code: code ?? undefined,
        signal: signal ?? undefined,
      }),
      timedOut: false,
    });
  });
}

function _awaitRunnerOutcome(
  options: Readonly<AwaitRunnerOutcomeOptions>,
): Promise<RunnerOutcome> {
  return new Promise<RunnerOutcome>((resolvePromise) => {
    let settled = false;
    let drainTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (result: Readonly<RunnerExitResult>): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeoutId);
      if (drainTimer !== undefined) {
        clearTimeout(drainTimer);
      }
      resolvePromise(_buildRunnerOutcome({ result, output: options }));
    };
    const timeoutId = setTimeout(() => {
      finish({ exitCode: TIMEOUT_EXIT_CODE, timedOut: true });
    }, options.runTimeoutMs);
    _watchChildSettlement({ child: options.child, onSettled: finish });
    options.child.once("exit", (code, signal) => {
      if (settled || drainTimer !== undefined) {
        return;
      }
      drainTimer = setTimeout(() => {
        finish({
          exitCode: _normalizeExitCode({
            code: code ?? undefined,
            signal: signal ?? undefined,
          }),
          timedOut: false,
        });
      }, EXIT_STDIO_DRAIN_MS);
    });
  });
}

/** Spawns a driver runner child and races close/exit/error against timeout. */
export async function runBoundedRunnerProcess(
  options: Readonly<BoundedRunnerOptions>,
): Promise<{ child: ChildProcess; outcome: RunnerOutcome }> {
  const child = spawn(options.command, [...options.args], {
    cwd: options.cwd,
    env: options.env,
    detached: options.detached,
    stdio: ["ignore", "pipe", "pipe"],
  });
  options.onChildCreated?.(child);
  try {
    options.onChildSpawned?.(child.pid);
  } catch (callbackError: unknown) {
    await terminateProcessTree({ child, detached: options.detached });
    throw callbackError;
  }
  const { stdoutCapture, stderrCapture } = _attachOutputStreams(child);
  const outcome = await _awaitRunnerOutcome({
    child,
    runTimeoutMs: options.runTimeoutMs,
    stdoutCapture,
    stderrCapture,
  });
  return { child, outcome };
}

/** Signals a spawned child process or detached POSIX group synchronously. */
export function signalProcessTreeSync(
  options: Readonly<{
    child: ChildProcess;
    detached: boolean;
    signal: NodeJS.Signals;
  }>,
): void {
  const pid = options.child.pid;
  if (pid === undefined) {
    return;
  }
  if (
    options.detached &&
    process.platform !== "win32" &&
    pid > 0 &&
    pid !== process.pid &&
    _trySignalGroup({ pgid: pid, signal: options.signal })
  ) {
    return;
  }
  try {
    options.child.kill(options.signal);
  } catch {
    return;
  }
}

/** Registers temporary SIGINT/SIGTERM handlers for one active driver run. */
export function registerDriverSignalGuards(
  options: Readonly<{
    getChild: () => ChildProcess | undefined;
    detached: boolean;
    isolatedRootDir: string;
    onInterrupt: (signal: NodeJS.Signals) => void;
  }>,
): () => void {
  const onSignal = (signal: NodeJS.Signals): void => {
    options.onInterrupt(signal);
    const active = options.getChild();
    if (active !== undefined) {
      signalProcessTreeSync({
        child: active,
        detached: options.detached,
        signal: "SIGTERM",
      });
    }
    try {
      rmSync(options.isolatedRootDir, { recursive: true, force: true });
    } catch {
      return;
    }
  };
  const onSigInt = (): void => {
    onSignal("SIGINT");
  };
  const onSigTerm = (): void => {
    onSignal("SIGTERM");
  };
  process.on("SIGINT", onSigInt);
  process.on("SIGTERM", onSigTerm);
  return () => {
    process.off("SIGINT", onSigInt);
    process.off("SIGTERM", onSigTerm);
  };
}

/** Terminates only this run's spawned child process or POSIX process group. */
export async function terminateProcessTree(
  options: Readonly<{ child: ChildProcess; detached: boolean }>,
): Promise<void> {
  const { child, detached } = options;
  const pid = child.pid;
  if (pid === undefined) {
    return;
  }
  if (
    detached &&
    process.platform !== "win32" &&
    pid > 0 &&
    pid !== process.pid &&
    _trySignalGroup({ pgid: pid, signal: "SIGTERM" })
  ) {
    const exited = await _waitForGroupExit({
      pgid: pid,
      timeoutMs: GROUP_EXIT_GRACE_MS,
    });
    if (!exited) {
      _trySignalGroup({ pgid: pid, signal: "SIGKILL" });
      await _waitForGroupExit({ pgid: pid, timeoutMs: GROUP_KILL_WAIT_MS });
    }
  }
  await terminateChildProcess(child);
}

const execFileAsync = promisify(execFile);

/** Identifies a packaged executable for the passive single-instance check. */
async function _getBundleIdentifierFromExecutablePath(
  executable: string,
): Promise<string | undefined> {
  const macOsDirectory = dirname(executable);
  if (
    basename(macOsDirectory) !== "MacOS" ||
    basename(dirname(macOsDirectory)) !== "Contents"
  ) {
    return undefined;
  }
  const { metadata } = await parseAndInspectInfoPlist(
    join(macOsDirectory, "../Info.plist"),
  );
  return metadata?.executableName === basename(executable) &&
    /^[a-zA-Z0-9.-]+$/.test(metadata.bundleIdentifier)
    ? metadata.bundleIdentifier
    : undefined;
}

/**
 * Gives runApp and probeNoDriverListener the live owner of this exact
 * single-instance socket, without opening a connection or focusing the app.
 * Missing or ambiguous OS evidence leaves the early exit unattributed.
 */
export async function getIncumbentPidFromExecutablePath(
  executable: string,
): Promise<number | undefined> {
  if (process.platform !== "darwin") {
    return undefined;
  }
  try {
    const identifier = await _getBundleIdentifierFromExecutablePath(executable);
    if (!identifier) {
      return undefined;
    }
    // Mirror the macOS single-instance plugin's identifier normalization.
    const socket = `/tmp/${identifier.replace(/[.-]/g, "_")}_si.sock`;
    if (!(await lstat(socket)).isSocket()) {
      return undefined;
    }
    const { stdout } = await execFileAsync(
      "/usr/sbin/lsof",
      ["-nP", "-a", "-U", "-Fpcn", "--", socket],
      { timeout: 3000 },
    );
    const lines = stdout.split("\n");
    const owners = lines.filter((line) => {
      return /^p[1-9]\d*$/.test(line);
    });
    if (owners.length !== 1 || !lines.includes(`n${socket}`)) {
      return undefined;
    }
    const pid = Number(owners[0]?.slice(1));
    const owner = await execFileAsync(
      "/bin/ps",
      ["-ww", "-p", String(pid), "-o", "comm="],
      { timeout: 1500 },
    );
    const running = owner.stdout.trim();
    return basename(running) === basename(executable) &&
      (await _getBundleIdentifierFromExecutablePath(running)) === identifier
      ? pid
      : undefined;
  } catch {
    return undefined;
  }
}
