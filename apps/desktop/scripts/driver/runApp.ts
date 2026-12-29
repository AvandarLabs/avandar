import { realpathSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDriver, getMacArchFromTarget } from "./buildDriver";
import {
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
  runBoundedRunnerProcess,
  terminateProcessTree,
  tryCaptureFallbackScreenshot,
} from "./driverRunHelpers";
import type { BuildDriverOptions } from "./buildDriver";
import type {
  DriverInspectOptions,
  ParsedRunAppCliArgs,
} from "./driverCliHelpers";
import type {
  DriverRunEvidence,
  DriverRunPhase,
} from "./driverEvidenceHelpers";
import type { IsolatedRunDirs } from "./driverLifecycleHelpers";
import type {
  FallbackScreenshotResult,
  RunnerOutcome,
} from "./driverRunHelpers";
import type {
  DriverBuildFlavor,
  DriverTargetTriple,
} from "./driverStageHelpers";
import type { ChildProcess } from "node:child_process";

export {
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

async function _captureTimeoutShotIfMissing(
  options: Readonly<{ port: number; evidenceDir: string }>,
): Promise<FallbackScreenshotResult | undefined> {
  const current = await readEvidenceReport(options.evidenceDir);
  if ((current?.screenshotBytes ?? 0) > 0) {
    return undefined;
  }
  return tryCaptureFallbackScreenshot({
    port: options.port,
    evidenceDir: options.evidenceDir,
  });
}

async function _executeDriverSession(
  options: Readonly<ExecuteSessionOptions>,
): Promise<number> {
  const detached = process.platform !== "win32";
  let child: ChildProcess | undefined;
  let outcome: RunnerOutcome = { exitCode: 1, timedOut: false, outputChunks: [] };
  let fallbackShot: FallbackScreenshotResult | undefined;
  try {
    const result = await runBoundedRunnerProcess({
      command:
        options.runOptions.runnerCommand ??
        resolve(options.desktopDir, "node_modules/.bin/wdio"),
      args: options.runOptions.runnerArgs ?? ["run", "wdio.conf.ts"],
      cwd: options.desktopDir,
      env: options.runnerEnv,
      runTimeoutMs: options.runTimeoutMs,
      detached,
      onChildSpawned: options.runOptions.onChildSpawned,
    });
    child = result.child;
    outcome = result.outcome;
    if (outcome.timedOut) {
      fallbackShot = await _captureTimeoutShotIfMissing({
        port: options.port,
        evidenceDir: options.evidenceDir,
      });
    }
    return outcome.exitCode;
  } finally {
    if (child !== undefined) {
      await terminateProcessTree({ child, detached });
    }
    await finalizeRunEvidence({
      evidenceDir: options.evidenceDir,
      wdioLogDir: options.dirs.wdioLogDir,
      initialEvidence: options.initialEvidence,
      outcome,
      fallbackShot,
    });
    await rm(options.dirs.isolatedRootDir, { recursive: true, force: true });
  }
}

async function _runCliFromArgv(argv: readonly string[]): Promise<void> {
  const parsed = parseRunAppCliArgs(argv);
  process.exitCode = await runApp(parsed.target, parsed.spec, {
    flavor: parsed.flavor,
    evidenceDir: parsed.evidenceDir,
    startTimeoutMs: parsed.startTimeoutMs,
    runTimeoutMs: parsed.runTimeoutMs,
    inspect: parsed.inspect,
  });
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
  const runId = `${typedTarget}-${flavor}-${Date.now()}-${process.pid}`;
  const evidenceDir =
    options.evidenceDir ?? resolve(repoRoot, ".temp/desktop-driver", runId);
  const dirs = await createIsolatedRunDirs();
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
  return _executeDriverSession({
    desktopDir,
    runnerEnv,
    port,
    evidenceDir,
    dirs,
    initialEvidence,
    runTimeoutMs,
    runOptions: options,
  });
}

if (_isDirectCliExecution()) {
  _runCliFromArgv(process.argv.slice(2)).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${sanitizeDriverText(message)}\n`);
    process.exitCode = 1;
  });
}
