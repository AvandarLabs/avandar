/*
 * Per-run isolated directory provisioning, sanitized child environment
 * construction, and final evidence/log reconciliation for `runApp`.
 */

import { mkdir, mkdtemp, open, readdir, writeFile } from "node:fs/promises";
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

type BuildFinalEvidenceOptions = {
  existing: DriverRunEvidence;
  outcome: RunnerOutcome;
  logLines: string[];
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

function _pickFinalScreenshot(options: Readonly<BuildFinalEvidenceOptions>): {
  screenshotFile: string | undefined;
  screenshotBytes: number;
} {
  const { existing, fallbackShot } = options;
  return existing.screenshotBytes > 0
    ? {
        screenshotFile: existing.screenshotFile,
        screenshotBytes: existing.screenshotBytes,
      }
    : {
        screenshotFile: fallbackShot?.screenshotFile,
        screenshotBytes: fallbackShot?.screenshotBytes ?? 0,
      };
}

function _buildFinalEvidenceRecord(
  options: Readonly<BuildFinalEvidenceOptions>,
): DriverRunEvidence {
  const { existing, outcome, logLines, fallbackShot } = options;
  const phases: DriverRunPhase[] = existing.phases.includes("launch")
    ? [...existing.phases]
    : ["launch", ...existing.phases];
  const { screenshotFile, screenshotBytes } = _pickFinalScreenshot(options);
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

/** Writes redacted logs and merges final status into `evidence.json`. */
export async function finalizeRunEvidence(
  options: Readonly<FinalizeEvidenceOptions>,
): Promise<void> {
  const existing =
    (await readEvidenceReport(options.evidenceDir)) ?? options.initialEvidence;
  const logLines = await _writeSanitizedProcessLog({
    evidenceDir: options.evidenceDir,
    wdioLogDir: options.wdioLogDir,
    stdoutText: options.outcome.stdoutText,
    stderrText: options.outcome.stderrText,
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
