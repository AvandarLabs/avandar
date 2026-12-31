import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDriver } from "./buildDriver";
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
  updateEvidenceReport,
} from "./driverEvidenceHelpers";
import {
  allocateFreeLoopbackPort,
  isDirectCliExecution,
} from "./driverFileHelpers";
import {
  createIsolatedRunDirs,
  makeRunnerEnvFromOptions,
} from "./driverLifecycleHelpers";
import { getIncumbentPidFromExecutablePath } from "./driverRunHelpers";
import { parseDriverTargetTriple } from "./driverStageHelpers";
import { executeDriverSession } from "./executeDriverSession";
import { makeDriverServiceEnv } from "./makeDriverServiceEnv";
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
  DriverBuildFlavor,
  DriverTargetTriple,
} from "./driverStageHelpers";
import type { DriverServiceOverrides } from "./makeDriverServiceEnv";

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
  services?: Readonly<DriverServiceOverrides>;
  buildDriver?: (
    target: string,
    options?: Readonly<BuildDriverOptions>,
  ) => Promise<string>;
  allocatePort?: () => Promise<number>;
  readIncumbent?: typeof getIncumbentPidFromExecutablePath;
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

type PreparedRun = {
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
  desktopDir: string;
  validatedSpec: { absoluteSpecPath: string; relativeSpecPath: string };
  binaryPath: string;
  port: number;
  evidenceDir: string;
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

async function _prepareDriverSession(
  options: Readonly<{ run: Readonly<PreparedRun>; dirs: IsolatedRunDirs }>,
): Promise<{
  initialEvidence: ReturnType<typeof makeInitialEvidence>;
  runnerEnv: ReturnType<typeof makeRunnerEnvFromOptions>;
  runTimeoutMs: number;
}> {
  const { run, dirs } = options;
  const { port, evidenceDir, runOptions } = run;
  runOptions.onUserDirCreated?.(dirs.userDataDir);
  const runTimeoutMs = runOptions.runTimeoutMs ?? DEFAULT_RUN_TIMEOUT_MS;
  const initialEvidence = makeInitialEvidence({
    target: run.target,
    flavor: run.flavor,
    spec: run.validatedSpec.relativeSpecPath,
    port,
  });
  await writeEvidenceReport({ evidenceDir, evidence: initialEvidence });
  const runnerEnv = makeRunnerEnvFromOptions({
    baseEnv: runOptions.env ?? process.env,
    binaryPath: run.binaryPath,
    port,
    absoluteSpecPath: run.validatedSpec.absoluteSpecPath,
    userDataDir: dirs.userDataDir,
    wdioLogDir: dirs.wdioLogDir,
    evidenceDir,
    startTimeoutMs: runOptions.startTimeoutMs ?? DEFAULT_START_TIMEOUT_MS,
    waitforTimeoutMs: runOptions.waitforTimeoutMs ?? DEFAULT_WAITFOR_TIMEOUT_MS,
    mochaTimeoutMs: Math.max(5000, runTimeoutMs - 5000),
    inspect: runOptions.inspect,
    services: runOptions.services,
  });
  return { initialEvidence, runnerEnv, runTimeoutMs };
}

async function _attributeIncumbentDriverExit(
  options: Readonly<{
    run: Readonly<PreparedRun>;
    incumbentPidBeforeLaunch: number | undefined;
    exitCode: number;
    readOwner: typeof getIncumbentPidFromExecutablePath;
  }>,
): Promise<void> {
  const { run, incumbentPidBeforeLaunch, exitCode, readOwner } = options;
  if (incumbentPidBeforeLaunch === undefined || exitCode === 0) {
    return;
  }
  const report = await readEvidenceReport(run.evidenceDir);
  // WDIO reports the app's own exit separately from its runner exit.
  if (
    report?.connected === false &&
    report.logs.some((line) => {
      return line.includes(
        "Tauri app exited before the embedded WebDriver server became ready (code=0, signal=null)",
      );
    }) &&
    (await readOwner(run.binaryPath)) === incumbentPidBeforeLaunch
  ) {
    await updateEvidenceReport({
      evidenceDir: run.evidenceDir,
      patch: {
        error:
          "This copy of Avandar is already running. Close it before starting the driver.",
      },
    });
  }
}

async function _startDriverSession(
  options: Readonly<{ run: Readonly<PreparedRun>; dirs: IsolatedRunDirs }>,
): Promise<number> {
  const { run, dirs } = options;
  const prepared = await _prepareDriverSession({ run, dirs });
  const { readIncumbent: readOwner = getIncumbentPidFromExecutablePath } =
    run.runOptions;
  const incumbentPidBeforeLaunch = await readOwner(run.binaryPath);
  const exitCode = await executeDriverSession({
    desktopDir: run.desktopDir,
    runnerEnv: prepared.runnerEnv,
    port: run.port,
    evidenceDir: run.evidenceDir,
    dirs,
    initialEvidence: prepared.initialEvidence,
    runTimeoutMs: prepared.runTimeoutMs,
    runOptions: run.runOptions,
  });
  await _attributeIncumbentDriverExit({
    run,
    incumbentPidBeforeLaunch,
    exitCode,
    readOwner,
  });
  return exitCode;
}

function _writeCliSummary(
  options: Readonly<{
    summary: string;
    exitCode: number;
    cli: Readonly<RunAppCliOptions>;
  }>,
): void {
  const write =
    options.exitCode === 0
      ? (options.cli.writeStdout ??
        ((text: string) => {
          process.stdout.write(text);
        }))
      : (options.cli.writeStderr ??
        ((text: string) => {
          process.stderr.write(text);
        }));
  write(options.summary);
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
    services: parsed.services,
  });
  const evidence = await readEvidenceReport(evidenceDir);
  const summary = formatCliRunSummary({
    evidence,
    exitCode,
    evidenceDir,
    repoRoot,
  });
  _writeCliSummary({ summary, exitCode, cli: options });
  return exitCode;
}

/**
 * Builds or reuses the staged desktop driver executable, runs a validated
 * WebdriverIO spec against it in an isolated environment, and saves sanitized
 * logs and screenshots to the evidence directory.
 *
 * Called by `runAppCli`, `checkDesktop`, and driver tests; returns a process
 * exit code (`0` when the session connects and all tests pass, non-zero
 * otherwise).
 */
export async function runApp(
  target: string,
  spec: string,
  options: Readonly<RunAppOptions> = {},
): Promise<number> {
  const typedTarget = parseDriverTargetTriple(target);
  const repoRoot = options.repoRoot ?? _getDefaultRepoRoot();
  const desktopDir = resolve(repoRoot, "apps/desktop");
  const validatedSpec = await validateDriverSpecPath({ spec, desktopDir });
  const flavor = options.flavor ?? "driver";
  // Refuse an address outside this computer before a long build starts.
  makeDriverServiceEnv(options.services);
  const binaryPath = await (options.buildDriver ?? buildDriver)(typedTarget, {
    flavor,
    repoRoot,
    services: options.services,
  });
  const port = await (options.allocatePort ?? allocateFreeLoopbackPort)();
  const evidenceDir =
    options.evidenceDir !== undefined
      ? resolve(options.evidenceDir)
      : _makeDefaultEvidenceDir({ repoRoot, target: typedTarget, flavor });
  const dirs = await createIsolatedRunDirs();
  try {
    return await _startDriverSession({
      run: {
        target: typedTarget,
        flavor,
        desktopDir,
        validatedSpec,
        binaryPath,
        port,
        evidenceDir,
        runOptions: options,
      },
      dirs,
    });
  } finally {
    await rm(dirs.isolatedRootDir, { recursive: true, force: true }).catch(
      () => {
        return undefined;
      },
    );
  }
}

if (isDirectCliExecution(import.meta.url)) {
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
