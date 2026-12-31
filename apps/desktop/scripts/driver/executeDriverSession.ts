import { resolve } from "node:path";
import { finalizeRunEvidence } from "./driverLifecycleHelpers";
import {
  registerDriverSignalGuards,
  runBoundedRunnerProcess,
  terminateProcessTree,
} from "./driverRunHelpers";
import { captureTimeoutShotIfMissing } from "./driverScreenshotHelpers";
import type {
  DriverRunEvidence,
  SavedScreenshotResult,
} from "./driverEvidenceHelpers";
import type { IsolatedRunDirs } from "./driverLifecycleHelpers";
import type { BoundedRunnerOptions, RunnerOutcome } from "./driverRunHelpers";
import type { ChildProcess } from "node:child_process";

/** Everything needed to launch, observe, and finalize one driver session. */
export type ExecuteDriverSessionOptions = {
  desktopDir: string;
  runnerEnv: NodeJS.ProcessEnv;
  port: number;
  evidenceDir: string;
  dirs: Readonly<IsolatedRunDirs>;
  initialEvidence: DriverRunEvidence;
  runTimeoutMs: number;
  runOptions: Readonly<{
    runnerCommand?: string;
    runnerArgs?: readonly string[];
    onChildSpawned?: BoundedRunnerOptions["onChildSpawned"];
  }>;
};

type FinalizedOutcome = {
  outcome: RunnerOutcome;
  fallbackShot?: SavedScreenshotResult;
};

const EMPTY_RUNNER_OUTCOME: RunnerOutcome = {
  exitCode: 1,
  timedOut: false,
  stdoutText: "",
  stderrText: "",
  stdoutTruncated: false,
  stderrTruncated: false,
};

async function _finalizeOutcomeAndFallback(
  options: Readonly<{
    outcome: RunnerOutcome;
    interruptedSignal: NodeJS.Signals | undefined;
    session: Readonly<ExecuteDriverSessionOptions>;
  }>,
): Promise<FinalizedOutcome> {
  if (options.interruptedSignal !== undefined) {
    return {
      outcome: {
        ...options.outcome,
        exitCode: options.interruptedSignal === "SIGINT" ? 130 : 143,
      },
    };
  }
  if (!options.outcome.timedOut) {
    return { outcome: options.outcome };
  }
  const fallbackShot = await captureTimeoutShotIfMissing({
    port: options.session.port,
    evidenceDir: options.session.evidenceDir,
  });
  return { outcome: options.outcome, fallbackShot };
}

async function _cleanupAndFinalizeSession(
  options: Readonly<{
    child: ChildProcess | undefined;
    detached: boolean;
    session: Readonly<ExecuteDriverSessionOptions>;
    finalized: Readonly<FinalizedOutcome>;
  }>,
): Promise<DriverRunEvidence> {
  let cleanupError: unknown;
  try {
    if (options.child !== undefined) {
      await terminateProcessTree({
        child: options.child,
        detached: options.detached,
      });
    }
  } catch (error: unknown) {
    cleanupError = error;
  }
  const finalEvidence = await finalizeRunEvidence({
    evidenceDir: options.session.evidenceDir,
    wdioLogDir: options.session.dirs.wdioLogDir,
    initialEvidence: options.session.initialEvidence,
    outcome: options.finalized.outcome,
    fallbackShot: options.finalized.fallbackShot,
    repoRoot: resolve(options.session.desktopDir, "../.."),
  });
  if (cleanupError !== undefined) {
    throw cleanupError;
  }
  return finalEvidence;
}

function _spawnSessionProcess(
  options: Readonly<{
    session: Readonly<ExecuteDriverSessionOptions>;
    detached: boolean;
    onChildCreated: (child: ChildProcess) => void;
  }>,
): Promise<{ child: ChildProcess; outcome: RunnerOutcome }> {
  const { session } = options;
  return runBoundedRunnerProcess({
    command:
      session.runOptions.runnerCommand ??
      resolve(session.desktopDir, "node_modules/.bin/wdio"),
    args: session.runOptions.runnerArgs ?? ["run", "wdio.conf.ts"],
    cwd: session.desktopDir,
    env: session.runnerEnv,
    runTimeoutMs: session.runTimeoutMs,
    detached: options.detached,
    onChildCreated: options.onChildCreated,
    onChildSpawned: session.runOptions.onChildSpawned,
  });
}

async function _runGuardedSession(
  options: Readonly<{
    session: Readonly<ExecuteDriverSessionOptions>;
    detached: boolean;
  }>,
): Promise<{
  child: ChildProcess | undefined;
  finalized: FinalizedOutcome;
  thrownError: unknown;
}> {
  const { session, detached } = options;
  let child: ChildProcess | undefined;
  let interruptedSignal: NodeJS.Signals | undefined;
  let finalized: FinalizedOutcome = { outcome: EMPTY_RUNNER_OUTCOME };
  const unregisterSignals = registerDriverSignalGuards({
    getChild: () => {
      return child;
    },
    detached,
    isolatedRootDir: session.dirs.isolatedRootDir,
    onInterrupt: (signal) => {
      interruptedSignal = signal;
    },
  });
  let thrownError: unknown;
  try {
    const result = await _spawnSessionProcess({
      session,
      detached,
      onChildCreated: (spawned) => {
        child = spawned;
      },
    });
    finalized = await _finalizeOutcomeAndFallback({
      outcome: result.outcome,
      interruptedSignal,
      session,
    });
  } catch (error: unknown) {
    thrownError = error;
  } finally {
    unregisterSignals();
  }
  return { child, finalized, thrownError };
}

/**
 * Runs one driver session's WDIO process under signal guards, then stops that
 * process tree, writes the final evidence, and returns the exit code.
 *
 * Used by `runApp` once the isolated directories and initial evidence exist.
 */
export async function executeDriverSession(
  options: Readonly<ExecuteDriverSessionOptions>,
): Promise<number> {
  const detached = process.platform !== "win32";
  const { child, finalized, thrownError } = await _runGuardedSession({
    session: options,
    detached,
  });
  const finalEvidence = await _cleanupAndFinalizeSession({
    child,
    detached,
    session: options,
    finalized,
  });
  if (thrownError !== undefined) {
    throw thrownError;
  }
  return finalEvidence.exitCode ?? 1;
}
