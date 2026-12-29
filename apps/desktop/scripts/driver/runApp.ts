import { realpathSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDriver, getMacArchFromTarget } from "./buildDriver";
import {
  formatCliRunSummary,
  getHostDriverTarget,
  parseRunAppCliArgs,
  validateDriverSpecPath,
} from "./driverCliHelpers";
import {
  makeInitialEvidence,
  readEvidenceReport,
  sanitizeDriverText,
  writeEvidenceReport,
} from "./driverEvidenceHelpers";
import { allocateFreeLoopbackPort } from "./driverFileHelpers";
import {
  createIsolatedRunDirs,
  finalizeRunEvidence,
  makeRunnerEnvFromOptions,
} from "./driverLifecycleHelpers";
import {
  registerDriverSignalGuards,
  runBoundedRunnerProcess,
  terminateProcessTree,
} from "./driverRunHelpers";
import { captureTimeoutShotIfMissing } from "./driverScreenshotHelpers";
import type { BuildDriverOptions } from "./buildDriver";
import type {
  DriverInspectOptions,
  ParsedRunAppCliArgs,
} from "./driverCliHelpers";
import type {
  DriverRunEvidence,
  DriverRunPhase,
  SavedScreenshotResult,
} from "./driverEvidenceHelpers";
import type { IsolatedRunDirs } from "./driverLifecycleHelpers";
import type { RunnerOutcome } from "./driverRunHelpers";
import type {
  DriverBuildFlavor,
  DriverTargetTriple,
} from "./driverStageHelpers";
import type { ChildProcess } from "node:child_process";

export {
  formatCliRunSummary,
  getHostDriverTarget,
  parseRunAppCliArgs,
  readEvidenceReport,
  sanitizeDriverText,
  validateDriverSpecPath,
};
export type {
  DriverInspectOptions,
  DriverRunEvidence,
  DriverRunPhase,
  ParsedRunAppCliArgs,
};

/** Options controlling a single packaged desktop WebdriverIO run. */
export type RunAppOptions = {
  flavor?: DriverBuildFlavor;
  repoRoot?: string;
  evidenceDir?: string;
  startTimeoutMs?: number;
  waitforTimeoutMs?: number;
  runTimeoutMs?: number;
  inspect?: DriverInspectOptions;
  buildDriver?: (
    target: string,
    options?: Readonly<BuildDriverOptions>,
  ) => Promise<string>;
  allocatePort?: () => Promise<number>;
  runnerCommand?: string;
  runnerArgs?: readonly string[];
  env?: Readonly<NodeJS.ProcessEnv>;
  onUserDirCreated?: (userDir: string) => void;
  onChildSpawned?: (pid: number | undefined) => void;
};

/** Options for invoking the CLI entrypoint with injectable IO streams. */
export type RunAppCliOptions = {
  repoRoot?: string;
  arch?: NodeJS.Architecture;
  runAppFn?: (
    target: string,
    spec: string,
    options?: Readonly<RunAppOptions>,
  ) => Promise<number>;
  writeStdout?: (text: string) => void;
  writeStderr?: (text: string) => void;
};

type ExecuteSessionOptions = {
  desktopDir: string;
  runnerEnv: NodeJS.ProcessEnv;
  port: number;
  evidenceDir: string;
  dirs: Readonly<IsolatedRunDirs>;
  initialEvidence: DriverRunEvidence;
  runTimeoutMs: number;
  runOptions: Readonly<RunAppOptions>;
};

const DEFAULT_START_TIMEOUT_MS = 30000;
const DEFAULT_WAITFOR_TIMEOUT_MS = 15000;
const DEFAULT_RUN_TIMEOUT_MS = 90000;

function _getDefaultRepoRoot(): string {
  const currentFileDir = dirname(fileURLToPath(import.meta.url));
  return resolve(currentFileDir, "../../../..");
}

function _makeDefaultEvidenceDir(
  options: Readonly<{
    repoRoot: string;
    target: DriverTargetTriple;
    flavor: DriverBuildFlavor;
  }>,
): string {
  const runId = `${options.target}-${options.flavor}-${Date.now()}-${process.pid}`;
  return resolve(options.repoRoot, ".temp/desktop-driver", runId);
}

function _isDirectCliExecution(): boolean {
  const invokedPath = process.argv[1];
  if (invokedPath === undefined || invokedPath.length === 0) {
    return false;
  }
  try {
    return (
      realpathSync(fileURLToPath(import.meta.url)) === realpathSync(invokedPath)
    );
  } catch {
    return import.meta.url === pathToFileURL(resolve(invokedPath)).href;
  }
}

async function _finalizeOutcomeAndFallback(
  options: Readonly<{
    outcome: RunnerOutcome;
    interruptedSignal: NodeJS.Signals | undefined;
    port: number;
    evidenceDir: string;
  }>,
): Promise<{ outcome: RunnerOutcome; fallbackShot?: SavedScreenshotResult }> {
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
    port: options.port,
    evidenceDir: options.evidenceDir,
  });
  return { outcome: options.outcome, fallbackShot };
}

type SessionCleanupState = {
  child: ChildProcess | undefined;
  detached: boolean;
  session: Readonly<ExecuteSessionOptions>;
  outcome: RunnerOutcome;
  fallbackShot?: SavedScreenshotResult;
};

async function _cleanupAndFinalizeSession(
  options: Readonly<SessionCleanupState>,
): Promise<void> {
  try {
    if (options.child !== undefined) {
      await terminateProcessTree({
        child: options.child,
        detached: options.detached,
      });
    }
  } finally {
    await finalizeRunEvidence({
      evidenceDir: options.session.evidenceDir,
      wdioLogDir: options.session.dirs.wdioLogDir,
      initialEvidence: options.session.initialEvidence,
      outcome: options.outcome,
      fallbackShot: options.fallbackShot,
    });
  }
}

function _spawnSessionProcess(
  options: Readonly<{
    session: Readonly<ExecuteSessionOptions>;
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

const EMPTY_RUNNER_OUTCOME: RunnerOutcome = {
  exitCode: 1,
  timedOut: false,
  stdoutText: "",
  stderrText: "",
};

async function _executeDriverSession(
  options: Readonly<ExecuteSessionOptions>,
): Promise<number> {
  const detached = process.platform !== "win32";
  let child: ChildProcess | undefined;
  let interruptedSignal: NodeJS.Signals | undefined;
  let outcome = EMPTY_RUNNER_OUTCOME;
  let fallbackShot: SavedScreenshotResult | undefined;
  const unregisterSignals = registerDriverSignalGuards({
    getChild: () => child,
    detached,
    isolatedRootDir: options.dirs.isolatedRootDir,
    onInterrupt: (signal) => {
      interruptedSignal = signal;
    },
  });
  try {
    const result = await _spawnSessionProcess({
      session: options,
      detached,
      onChildCreated: (spawned) => {
        child = spawned;
      },
    });
    const finalized = await _finalizeOutcomeAndFallback({
      outcome: result.outcome,
      interruptedSignal,
      port: options.port,
      evidenceDir: options.evidenceDir,
    });
    outcome = finalized.outcome;
    fallbackShot = finalized.fallbackShot;
    return outcome.exitCode;
  } finally {
    unregisterSignals();
    await _cleanupAndFinalizeSession({
      child,
      detached,
      session: options,
      outcome,
      fallbackShot,
    });
  }
}

/**
 * Runs the CLI entrypoint for `driver:run` and `driver:inspect`, printing a
 * concise sanitized summary to stdout on pass or stderr on failure.
 *
 * Used by direct CLI invocation and tested directly with injected streams.
 */
export async function runAppCli(
  argv: readonly string[],
  options: Readonly<RunAppCliOptions> = {},
): Promise<number> {
  const repoRoot = options.repoRoot ?? _getDefaultRepoRoot();
  const parsed = parseRunAppCliArgs(argv, { arch: options.arch });
  const evidenceDir =
    parsed.evidenceDir !== undefined
      ? resolve(parsed.evidenceDir)
      : _makeDefaultEvidenceDir({
          repoRoot,
          target: parsed.target,
          flavor: parsed.flavor,
        });
  const runner = options.runAppFn ?? runApp;
  const exitCode = await runner(parsed.target, parsed.spec, {
    flavor: parsed.flavor,
    repoRoot,
    evidenceDir,
    startTimeoutMs: parsed.startTimeoutMs,
    runTimeoutMs: parsed.runTimeoutMs,
    inspect: parsed.inspect,
  });
  const evidence = await readEvidenceReport(evidenceDir);
  const summary = formatCliRunSummary({
    evidence,
    exitCode,
    evidenceDir,
    repoRoot,
  });
  if (exitCode === 0) {
    (options.writeStdout ?? ((text) => process.stdout.write(text)))(summary);
  } else {
    (options.writeStderr ?? ((text) => process.stderr.write(text)))(summary);
  }
  return exitCode;
}

/**
 * Builds or reuses the staged desktop driver executable and runs a validated
 * WebdriverIO spec against it on an isolated loopback port and user directory.
 *
 * Races readiness against process exit and a bounded timeout, preserves
 * redacted logs and screenshots in the evidence directory, cleans up the
 * isolated user directory, and terminates only this run's child process.
 */
export async function runApp(
  target: string,
  spec: string,
  options: Readonly<RunAppOptions> = {},
): Promise<number> {
  getMacArchFromTarget(target);
  const typedTarget = target as DriverTargetTriple;
  const repoRoot = options.repoRoot ?? _getDefaultRepoRoot();
  const desktopDir = resolve(repoRoot, "apps/desktop");
  const validatedSpec = await validateDriverSpecPath({ spec, desktopDir });
  const flavor = options.flavor ?? "driver";
  const binaryPath = await (options.buildDriver ?? buildDriver)(typedTarget, {
    flavor,
    repoRoot,
  });
  const port = await (options.allocatePort ?? allocateFreeLoopbackPort)();
  const evidenceDir =
    options.evidenceDir !== undefined
      ? resolve(options.evidenceDir)
      : _makeDefaultEvidenceDir({ repoRoot, target: typedTarget, flavor });
  const dirs = await createIsolatedRunDirs();
  try {
    options.onUserDirCreated?.(dirs.userDataDir);
    const runTimeoutMs = options.runTimeoutMs ?? DEFAULT_RUN_TIMEOUT_MS;
    const initialEvidence = makeInitialEvidence({
      target: typedTarget,
      flavor,
      spec: validatedSpec.relativeSpecPath,
      port,
    });
    await writeEvidenceReport({ evidenceDir, evidence: initialEvidence });
    const runnerEnv = makeRunnerEnvFromOptions({
      baseEnv: options.env ?? process.env,
      binaryPath,
      port,
      absoluteSpecPath: validatedSpec.absoluteSpecPath,
      userDataDir: dirs.userDataDir,
      wdioLogDir: dirs.wdioLogDir,
      evidenceDir,
      startTimeoutMs: options.startTimeoutMs ?? DEFAULT_START_TIMEOUT_MS,
      waitforTimeoutMs: options.waitforTimeoutMs ?? DEFAULT_WAITFOR_TIMEOUT_MS,
      mochaTimeoutMs: Math.max(5000, runTimeoutMs - 5000),
      inspect: options.inspect,
    });
    return await _executeDriverSession({
      desktopDir,
      runnerEnv,
      port,
      evidenceDir,
      dirs,
      initialEvidence,
      runTimeoutMs,
      runOptions: options,
    });
  } finally {
    await rm(dirs.isolatedRootDir, { recursive: true, force: true }).catch(
      () => undefined,
    );
  }
}

if (_isDirectCliExecution()) {
  runAppCli(process.argv.slice(2))
    .then((exitCode) => {
      process.exitCode = exitCode;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${sanitizeDriverText(message)}\n`);
      process.exitCode = 1;
    });
}
