/*
 * Bounded runner execution and scoped process-group cleanup helpers for the
 * desktop driver runner.
 */

import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { terminateChildProcess } from "./driverFileHelpers";
import type { ChildProcess } from "node:child_process";

/** Outcome of a bounded driver runner subprocess invocation. */
export type RunnerOutcome = {
  exitCode: number;
  timedOut: boolean;
  spawnError?: string;
  stdoutText: string;
  stderrText: string;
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
  stdoutBuffers: readonly Buffer[];
  stderrBuffers: readonly Buffer[];
};

type RunnerExitResult = Pick<
  RunnerOutcome,
  "exitCode" | "timedOut" | "spawnError"
>;

const GROUP_EXIT_GRACE_MS = 1500;
const GROUP_KILL_WAIT_MS = 500;
const EXIT_STDIO_DRAIN_MS = 200;
const MAX_CAPTURED_LOG_BYTES = 262144;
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
  options: Readonly<{ code: number | null; signal: NodeJS.Signals | null }>,
): number {
  const normalized = options.code === null ? 1 : options.code;
  return options.signal !== null && normalized === 0 ? 1 : normalized;
}

function _attachOutputStreams(child: ChildProcess): {
  stdoutBuffers: Buffer[];
  stderrBuffers: Buffer[];
} {
  const stdoutBuffers: Buffer[] = [];
  const stderrBuffers: Buffer[] = [];
  let capturedBytes = 0;
  const appendTo = (target: Buffer[]) => {
    return (chunk: Buffer): void => {
      const remaining = MAX_CAPTURED_LOG_BYTES - capturedBytes;
      if (remaining <= 0) {
        return;
      }
      const slice =
        chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      target.push(Buffer.from(slice));
      capturedBytes += slice.length;
    };
  };
  child.stdout?.on("data", appendTo(stdoutBuffers));
  child.stderr?.on("data", appendTo(stderrBuffers));
  return { stdoutBuffers, stderrBuffers };
}

function _buildRunnerOutcome(
  options: Readonly<{
    result: Readonly<RunnerExitResult>;
    output: Readonly<AwaitRunnerOutcomeOptions>;
  }>,
): RunnerOutcome {
  return {
    ...options.result,
    stdoutText: Buffer.concat(options.output.stdoutBuffers).toString("utf8"),
    stderrText: Buffer.concat(options.output.stderrBuffers).toString("utf8"),
  };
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
    options.child.once("error", (error) => {
      finish({ exitCode: 1, timedOut: false, spawnError: error.message });
    });
    options.child.once("close", (code, signal) => {
      finish({
        exitCode: _normalizeExitCode({ code, signal }),
        timedOut: false,
      });
    });
    options.child.once("exit", (code, signal) => {
      if (settled || drainTimer !== undefined) {
        return;
      }
      drainTimer = setTimeout(() => {
        finish({
          exitCode: _normalizeExitCode({ code, signal }),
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
  const { stdoutBuffers, stderrBuffers } = _attachOutputStreams(child);
  const outcome = await _awaitRunnerOutcome({
    child,
    runTimeoutMs: options.runTimeoutMs,
    stdoutBuffers,
    stderrBuffers,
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
