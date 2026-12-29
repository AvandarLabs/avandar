/*
 * Per-run isolated directory provisioning, sanitized child environment
 * construction, and final evidence/log reconciliation for `runApp`.
 */

import { mkdir, mkdtemp, open, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BUILT_IN_DRIVER_SPECS,
  DRIVER_RUN_ENV,
  hasOrderedBuiltInPhases,
  PROCESS_LOG_FILENAME,
  readEvidenceReport,
  sanitizeDriverText,
  writeEvidenceReport,
} from "./driverEvidenceHelpers";
import { provisionIsolatedUserHome } from "./driverIsolationHelpers";
import {
  DRIVER_FRONTEND_STANDIN_ENV,
  makeStandinProcessEnv,
} from "./driverStageHelpers";
import type { DriverInspectOptions } from "./driverCliHelpers";
import type {
  DriverRunEvidence,
  DriverRunPhase,
  SavedScreenshotResult,
} from "./driverEvidenceHelpers";
import type { RunnerOutcome } from "./driverRunHelpers";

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
  fallbackShot?: SavedScreenshotResult;
};

type ReadLogFilesOptions = {
  wdioLogDir: string;
  names: readonly string[];
  index: number;
  remainingBytes: number;
  collected: readonly string[];
};

const MAX_WDIO_LOG_BYTES = 262144;
const NO_CONNECT_REASON =
  "App exited before WebDriver connected; no renderer frame was available.";
const SPEC_FAIL_REASON =
  "Spec failed without saving a screenshot frame before exit.";

function _buildInspectEnvEntries(
  inspect: Readonly<DriverInspectOptions> | undefined,
): Record<string, string> {
  if (inspect === undefined) {
    return {};
  }
  const pairs: ReadonlyArray<[string, string | undefined]> = [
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

async function _readCappedFileUtf8(
  options: Readonly<{ filePath: string; maxBytes: number }>,
): Promise<{ text: string; bytesRead: number }> {
  if (options.maxBytes <= 0) {
    return { text: "", bytesRead: 0 };
  }
  const handle = await open(options.filePath, "r").catch(() => {
    return undefined;
  });
  if (handle === undefined) {
    return { text: "", bytesRead: 0 };
  }
  try {
    const buffer = Buffer.alloc(options.maxBytes);
    const { bytesRead } = await handle.read(buffer, 0, options.maxBytes, 0);
    return {
      text: buffer.subarray(0, bytesRead).toString("utf8"),
      bytesRead,
    };
  } finally {
    await handle.close().catch(() => {
      return undefined;
    });
  }
}

async function _readLogFilesBounded(
  options: Readonly<ReadLogFilesOptions>,
): Promise<string[]> {
  const name = options.names[options.index];
  if (name === undefined || options.remainingBytes <= 0) {
    return [...options.collected];
  }
  const { text, bytesRead } = await _readCappedFileUtf8({
    filePath: join(options.wdioLogDir, name),
    maxBytes: options.remainingBytes,
  });
  const nextCollected =
    text.length > 0
      ? [...options.collected, `[${name}]\n${text}`]
      : options.collected;
  return _readLogFilesBounded({
    wdioLogDir: options.wdioLogDir,
    names: options.names,
    index: options.index + 1,
    remainingBytes: options.remainingBytes - bytesRead,
    collected: nextCollected,
  });
}

async function _collectWdioLogFiles(wdioLogDir: string): Promise<string[]> {
  const entries = await readdir(wdioLogDir, { withFileTypes: true }).catch(
    () => {
      return [];
    },
  );
  const names = entries
    .filter((entry) => {
      return entry.isFile();
    })
    .map((entry) => {
      return entry.name;
    })
    .sort((left, right) => {
      return left.localeCompare(right);
    });
  return _readLogFilesBounded({
    wdioLogDir,
    names,
    index: 0,
    remainingBytes: MAX_WDIO_LOG_BYTES,
    collected: [],
  });
}

function _evaluateProcessFailure(
  options: Readonly<{ connected: boolean; outcome: RunnerOutcome }>,
): { error: string; screenshotReason: string } | undefined {
  const { connected, outcome } = options;
  if (outcome.spawnError !== undefined) {
    return {
      error: `Failed to spawn driver runner: ${outcome.spawnError}`,
      screenshotReason: "Driver runner failed to spawn; no frame existed.",
    };
  }
  if (outcome.timedOut) {
    return {
      error: "Desktop driver run timed out before completion.",
      screenshotReason: connected
        ? "Run timed out while connected; no screenshot frame was captured."
        : "Run timed out before WebDriver connected; no frame existed.",
    };
  }
  if (outcome.exitCode === 0) {
    return undefined;
  }
  return connected
    ? {
        error: `Desktop driver spec exited with code ${outcome.exitCode}.`,
        screenshotReason: SPEC_FAIL_REASON,
      }
    : {
        error: `App exited before WebDriver connected (exitCode=${outcome.exitCode}).`,
        screenshotReason: NO_CONNECT_REASON,
      };
}

function _evaluateZeroExitFailure(
  options: Readonly<{
    existing: DriverRunEvidence;
    phases: readonly DriverRunPhase[];
    screenshotBytes: number;
  }>,
): { error: string; screenshotReason: string } | undefined {
  const { existing, phases, screenshotBytes } = options;
  if (!existing.connected) {
    return {
      error: "The run ended before a WebDriver session opened.",
      screenshotReason: NO_CONNECT_REASON,
    };
  }
  if (existing.status === "failed" || (existing.failedTests ?? 0) > 0) {
    return {
      error: existing.error ?? "A test failed during the desktop driver run.",
      screenshotReason: SPEC_FAIL_REASON,
    };
  }
  if ((existing.passedTests ?? 0) < 1) {
    return {
      error: "The run exited cleanly without executing any passing test.",
      screenshotReason: "No passing test executed; no frame was captured.",
    };
  }
  if (BUILT_IN_DRIVER_SPECS.has(existing.spec)) {
    const builtInReason = !hasOrderedBuiltInPhases(phases)
      ? "Built-in spec exited before completing all lifecycle phases."
      : screenshotBytes <= 0
        ? "Built-in spec exited without saving a screenshot frame."
        : undefined;
    if (builtInReason !== undefined) {
      return { error: builtInReason, screenshotReason: builtInReason };
    }
  }
  return undefined;
}

async function _writeSanitizedProcessLog(
  options: Readonly<{
    evidenceDir: string;
    wdioLogDir: string;
    stdoutText: string;
    stderrText: string;
  }>,
): Promise<string[]> {
  const wdioFileLogs = await _collectWdioLogFiles(options.wdioLogDir);
  const rawSections = [
    options.stdoutText,
    options.stderrText,
    ...wdioFileLogs,
  ].filter((section) => {
    return section.length > 0;
  });
  const sanitizedLogText = sanitizeDriverText(rawSections.join("\n"));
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

function _buildFinalEvidenceRecord(
  options: Readonly<{
    existing: DriverRunEvidence;
    outcome: RunnerOutcome;
    logLines: string[];
    fallbackShot?: SavedScreenshotResult;
  }>,
): DriverRunEvidence {
  const { existing, outcome, logLines, fallbackShot } = options;
  const phases: DriverRunPhase[] = existing.phases.includes("launch")
    ? [...existing.phases]
    : ["launch", ...existing.phases];
  const screenshotFile =
    existing.screenshotBytes > 0
      ? existing.screenshotFile
      : fallbackShot?.screenshotFile;
  const screenshotBytes =
    existing.screenshotBytes > 0
      ? existing.screenshotBytes
      : (fallbackShot?.screenshotBytes ?? 0);
  const failure =
    _evaluateProcessFailure({ connected: existing.connected, outcome }) ??
    _evaluateZeroExitFailure({ existing, phases, screenshotBytes });
  const passed = failure === undefined;
  const effectiveExitCode = passed ? 0 : outcome.exitCode || 1;
  const screenshotReason =
    screenshotBytes > 0
      ? undefined
      : (existing.screenshotReason ??
        fallbackShot?.screenshotReason ??
        failure?.screenshotReason);
  return {
    ...existing,
    status: passed ? "passed" : "failed",
    exitCode: effectiveExitCode,
    phases,
    finalPhase: phases[phases.length - 1] ?? "launch",
    passedTests: existing.passedTests ?? 0,
    failedTests: existing.failedTests ?? 0,
    screenshotFile,
    screenshotBytes,
    screenshotReason,
    error: passed ? undefined : (existing.error ?? failure.error),
    logs: logLines,
    finishedAt: new Date().toISOString(),
  };
}

/** Creates an isolated temporary user-data and WDIO-log tree for one run. */
export async function createIsolatedRunDirs(): Promise<IsolatedRunDirs> {
  const isolatedRootDir = await mkdtemp(join(tmpdir(), "avandar-driver-run-"));
  const userDataDir = join(isolatedRootDir, "user");
  const wdioLogDir = join(isolatedRootDir, "wdio-logs");
  await Promise.all([
    mkdir(wdioLogDir, { recursive: true }),
    provisionIsolatedUserHome(userDataDir),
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

/** Writes redacted logs, merges final status, and returns the saved report. */
export async function finalizeRunEvidence(
  options: Readonly<FinalizeEvidenceOptions>,
): Promise<DriverRunEvidence> {
  const existing =
    (await readEvidenceReport(options.evidenceDir)) ?? options.initialEvidence;
  const logLines = await _writeSanitizedProcessLog({
    evidenceDir: options.evidenceDir,
    wdioLogDir: options.wdioLogDir,
    stdoutText: options.outcome.stdoutText,
    stderrText: options.outcome.stderrText,
  });
  return writeEvidenceReport({
    evidenceDir: options.evidenceDir,
    evidence: _buildFinalEvidenceRecord({
      existing,
      outcome: options.outcome,
      logLines,
      fallbackShot: options.fallbackShot,
    }),
  });
}
