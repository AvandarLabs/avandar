/*
 * Per-run isolated directory provisioning, sanitized child environment
 * construction, and final evidence/log reconciliation for `runApp`.
 */

import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DRIVER_RUN_ENV,
  PROCESS_LOG_FILENAME,
  readEvidenceReport,
  sanitizeDriverText,
  writeEvidenceReport,
} from "./driverEvidenceHelpers";
import {
  DRIVER_FRONTEND_STANDIN_ENV,
  makeStandinProcessEnv,
} from "./driverStageHelpers";
import type { DriverInspectOptions } from "./driverCliHelpers";
import type {
  DriverRunEvidence,
  DriverRunPhase,
} from "./driverEvidenceHelpers";
import type {
  FallbackScreenshotResult,
  RunnerOutcome,
} from "./driverRunHelpers";

/** Isolated temporary directories provisioned for one desktop driver run. */
export type IsolatedRunDirs = {
  isolatedRootDir: string;
  userDataDir: string;
  wdioLogDir: string;
};

/** Parameters used to construct the per-run child environment for WDIO. */
export type RunnerEnvOptions = {
  baseEnv: Readonly<NodeJS.ProcessEnv>;
  binaryPath: string;
  port: number;
  absoluteSpecPath: string;
  userDataDir: string;
  wdioLogDir: string;
  evidenceDir: string;
  startTimeoutMs: number;
  waitforTimeoutMs: number;
  mochaTimeoutMs: number;
  inspect?: DriverInspectOptions;
};

/** Parameters used to merge logs, screenshots, and status into evidence. */
export type FinalizeEvidenceOptions = {
  evidenceDir: string;
  wdioLogDir: string;
  initialEvidence: DriverRunEvidence;
  outcome: RunnerOutcome;
  fallbackShot?: FallbackScreenshotResult;
};

function _buildInspectEnvEntries(
  inspect: Readonly<DriverInspectOptions> | undefined,
): Record<string, string> {
  if (inspect === undefined) {
    return {};
  }
  const pairs: readonly [string, string | undefined][] = [
    [DRIVER_RUN_ENV.inspectReadSelector, inspect.readSelector],
    [DRIVER_RUN_ENV.inspectClickSelector, inspect.clickSelector],
    [DRIVER_RUN_ENV.inspectTypeSelector, inspect.typeSelector],
    [DRIVER_RUN_ENV.inspectTypeText, inspect.typeText],
    [DRIVER_RUN_ENV.inspectScreenshotName, inspect.screenshotName],
  ];
  return Object.fromEntries(
    pairs.filter((entry): entry is [string, string] => {
      return entry[1] !== undefined;
    }),
  );
}

async function _collectWdioLogFiles(wdioLogDir: string): Promise<string[]> {
  const entries = await readdir(wdioLogDir, { withFileTypes: true }).catch(
    () => [],
  );
  const files = entries
    .filter((entry) => {
      return entry.isFile();
    })
    .sort((left, right) => {
      return left.name.localeCompare(right.name);
    });
  const contents = await Promise.all(
    files.map(async (entry) => {
      const content = await readFile(join(wdioLogDir, entry.name), "utf8").catch(
        () => "",
      );
      return content.length > 0 ? `[${entry.name}]\n${content}` : "";
    }),
  );
  return contents.filter((item) => {
    return item.length > 0;
  });
}

function _buildDefaultFailureReason(
  options: Readonly<{
    connected: boolean;
    timedOut: boolean;
    exitCode: number;
    spawnError?: string;
  }>,
): { error: string; screenshotReason: string } {
  if (options.spawnError !== undefined) {
    return {
      error: `Failed to spawn driver runner: ${options.spawnError}`,
      screenshotReason: "Driver runner failed to spawn; no frame existed.",
    };
  }
  if (options.timedOut) {
    return {
      error: "Desktop driver run timed out before completion.",
      screenshotReason: options.connected
        ? "Run timed out while connected; no screenshot frame was captured."
        : "Run timed out before WebDriver connected; no frame existed.",
    };
  }
  if (!options.connected) {
    return {
      error: `App exited before WebDriver connected (exitCode=${options.exitCode}).`,
      screenshotReason:
        "App exited before WebDriver connected; no renderer frame was available.",
    };
  }
  return {
    error: `Desktop driver spec exited with code ${options.exitCode}.`,
    screenshotReason:
      "Spec failed without saving a screenshot frame before exit.",
  };
}

async function _writeSanitizedProcessLog(
  options: Readonly<{
    evidenceDir: string;
    wdioLogDir: string;
    outputChunks: readonly string[];
  }>,
): Promise<string[]> {
  const wdioFileLogs = await _collectWdioLogFiles(options.wdioLogDir);
  const sanitizedLogText = sanitizeDriverText(
    [...options.outputChunks, ...wdioFileLogs].join("\n"),
  );
  await writeFile(
    join(options.evidenceDir, PROCESS_LOG_FILENAME),
    sanitizedLogText.endsWith("\n")
      ? sanitizedLogText
      : `${sanitizedLogText}\n`,
    "utf8",
  );
  return sanitizedLogText
    .split(/\r?\n/)
    .map((line) => {
      return line.trimEnd();
    })
    .filter((line) => {
      return line.length > 0;
    });
}

/** Creates an isolated temporary user-data and WDIO-log tree for one run. */
export async function createIsolatedRunDirs(): Promise<IsolatedRunDirs> {
  const isolatedRootDir = await mkdtemp(join(tmpdir(), "avandar-driver-run-"));
  const userDataDir = join(isolatedRootDir, "user");
  const wdioLogDir = join(isolatedRootDir, "wdio-logs");
  const subDirs = [
    "Library/Application Support",
    "Library/Caches",
    "Library/Preferences",
    "Library/WebKit",
    "data",
    "config",
    "cache",
    "tmp",
  ];
  await Promise.all([
    mkdir(wdioLogDir, { recursive: true }),
    ...subDirs.map(async (rel) => {
      await mkdir(join(userDataDir, rel), { recursive: true });
    }),
  ]);
  return { isolatedRootDir, userDataDir, wdioLogDir };
}

/** Constructs the sanitized per-run environment passed to the WDIO process. */
export function makeRunnerEnvFromOptions(
  options: Readonly<RunnerEnvOptions>,
): NodeJS.ProcessEnv {
  return makeStandinProcessEnv(
    {
      ...DRIVER_FRONTEND_STANDIN_ENV,
      [DRIVER_RUN_ENV.binaryPath]: options.binaryPath,
      [DRIVER_RUN_ENV.port]: String(options.port),
      [DRIVER_RUN_ENV.specPath]: options.absoluteSpecPath,
      [DRIVER_RUN_ENV.userDir]: options.userDataDir,
      [DRIVER_RUN_ENV.wdioLogDir]: options.wdioLogDir,
      [DRIVER_RUN_ENV.evidenceDir]: options.evidenceDir,
      [DRIVER_RUN_ENV.startTimeoutMs]: String(options.startTimeoutMs),
      [DRIVER_RUN_ENV.waitforTimeoutMs]: String(options.waitforTimeoutMs),
      [DRIVER_RUN_ENV.mochaTimeoutMs]: String(options.mochaTimeoutMs),
      ..._buildInspectEnvEntries(options.inspect),
    },
    options.baseEnv,
  );
}

type BuildFinalEvidenceOptions = {
  existing: DriverRunEvidence;
  outcome: RunnerOutcome;
  logLines: string[];
  fallbackShot?: FallbackScreenshotResult;
};

function _buildFinalEvidenceRecord(
  options: Readonly<BuildFinalEvidenceOptions>,
): DriverRunEvidence {
  const { existing, outcome, logLines, fallbackShot } = options;
  const phases: DriverRunPhase[] = existing.phases.includes("launch")
    ? [...existing.phases]
    : ["launch", ...existing.phases];
  const screenshotBytes =
    existing.screenshotBytes > 0
      ? existing.screenshotBytes
      : (fallbackShot?.screenshotBytes ?? 0);
  const screenshotFile =
    existing.screenshotBytes > 0
      ? existing.screenshotFile
      : fallbackShot?.screenshotFile;
  const defaultFailure = _buildDefaultFailureReason({
    connected: existing.connected,
    timedOut: outcome.timedOut,
    exitCode: outcome.exitCode,
    spawnError: outcome.spawnError,
  });
  const passed = outcome.exitCode === 0 && !outcome.timedOut;
  const screenshotReason =
    screenshotBytes > 0
      ? undefined
      : (existing.screenshotReason ??
        fallbackShot?.screenshotReason ??
        (passed ? undefined : defaultFailure.screenshotReason));
  return {
    ...existing,
    status: passed ? "passed" : "failed",
    exitCode: outcome.exitCode,
    phases,
    finalPhase: phases[phases.length - 1] ?? "launch",
    screenshotFile,
    screenshotBytes,
    screenshotReason,
    error: passed ? undefined : (existing.error ?? defaultFailure.error),
    logs: logLines,
    finishedAt: new Date().toISOString(),
  };
}

/** Writes redacted logs and merges final status into `evidence.json`. */
export async function finalizeRunEvidence(
  options: Readonly<FinalizeEvidenceOptions>,
): Promise<void> {
  const existing =
    (await readEvidenceReport(options.evidenceDir)) ?? options.initialEvidence;
  const logLines = await _writeSanitizedProcessLog({
    evidenceDir: options.evidenceDir,
    wdioLogDir: options.wdioLogDir,
    outputChunks: options.outcome.outputChunks,
  });
  const evidence = _buildFinalEvidenceRecord({
    existing,
    outcome: options.outcome,
    logLines,
    fallbackShot: options.fallbackShot,
  });
  await writeEvidenceReport({
    evidenceDir: options.evidenceDir,
    evidence,
  });
}
