/*
 * Evidence types, env var keys, and atomic sanitized report persistence shared
 * across desktop driver modules.
 */

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sanitizeDriverText } from "./sanitizeDriverText";

export { sanitizeDriverText };

/** Environment variable names passed per run from `runApp` to WDIO. */
export const DRIVER_RUN_ENV = {
  /** Path of the app executable the session launches. */
  binaryPath: "AVANDAR_DRIVER_BINARY",
  /** Loopback port of the app's embedded WebDriver server. */
  port: "AVANDAR_DRIVER_PORT",
  /** Path of the spec file the session runs. */
  specPath: "AVANDAR_DRIVER_SPEC",
  /** Isolated user directory assigned to this run. */
  userDir: "AVANDAR_DRIVER_USER_DIR",
  /** Directory where WDIO writes its logs. */
  wdioLogDir: "AVANDAR_DRIVER_WDIO_LOG_DIR",
  /** Directory that receives the evidence report and screenshots. */
  evidenceDir: "AVANDAR_DRIVER_EVIDENCE_DIR",
  /** Milliseconds allowed for the app to start. */
  startTimeoutMs: "AVANDAR_DRIVER_START_TIMEOUT_MS",
  /** Default milliseconds for WDIO wait commands. */
  waitforTimeoutMs: "AVANDAR_DRIVER_WAITFOR_TIMEOUT_MS",
  /** Milliseconds allowed for each Mocha test. */
  mochaTimeoutMs: "AVANDAR_DRIVER_MOCHA_TIMEOUT_MS",
  /** Selector of the element whose text the inspect spec reads. */
  inspectReadSelector: "AVANDAR_INSPECT_READ_SELECTOR",
  /** Selector of the element the inspect spec clicks. */
  inspectClickSelector: "AVANDAR_INSPECT_CLICK_SELECTOR",
  /** Selector of the input the inspect spec types into. */
  inspectTypeSelector: "AVANDAR_INSPECT_TYPE_SELECTOR",
  /** Text the inspect spec types into that input. */
  inspectTypeText: "AVANDAR_INSPECT_TYPE_TEXT",
  /** Filename for the screenshot the inspect spec captures. */
  inspectScreenshotName: "AVANDAR_INSPECT_SCREENSHOT_NAME",
} as const;

/** Filename for the structured evidence report in an evidence directory. */
export const EVIDENCE_REPORT_FILENAME = "evidence.json";

/** Filename for sanitized process logs in an evidence directory. */
export const PROCESS_LOG_FILENAME = "process.log";

/** Default filename for captured WebDriver screenshots. */
export const DEFAULT_SCREENSHOT_FILENAME = "screenshot.png";

/** Filename for screenshots captured on test failure in WDIO hooks. */
export const FAILURE_SCREENSHOT_FILENAME = "failure.png";

/** Ordered lifecycle phases recorded during a desktop driver run. */
export const DRIVER_RUN_PHASES = [
  "launch",
  "connect",
  "ready",
  "interact",
  "complete",
] as const;

/** Lifecycle phase recorded in order during a desktop driver run. */
export type DriverRunPhase = (typeof DRIVER_RUN_PHASES)[number];

/** Terminal or active status for a desktop driver run report. */
export type DriverRunStatus = "running" | "passed" | "failed";

/** Redacted structured evidence saved for each desktop driver run. */
export type DriverRunEvidence = {
  status: DriverRunStatus;
  target: string;
  flavor: string;
  spec: string;
  port: number;
  exitCode: number | undefined;
  phases: DriverRunPhase[];
  finalPhase: DriverRunPhase;
  connected: boolean;
  passedTests: number;
  failedTests: number;
  screenshotFile: string | undefined;
  screenshotBytes: number;
  screenshotReason: string | undefined;
  activeState: string | undefined;
  observedTextBefore?: string;
  observedText: string | undefined;
  didTextChange?: boolean;
  /** Whether the sign-in server required a captcha. Only some specs ask. */
  isCaptchaRequired?: boolean;
  error: string | undefined;
  logs: string[];
  startedAt: string;
  finishedAt: string | undefined;
};

/** Options used to initialize a new evidence report before process launch. */
export type InitialEvidenceOptions = {
  target: string;
  flavor: string;
  spec: string;
  port: number;
};

/** Outcome of decoding, validating, and saving a PNG screenshot payload. */
export type SavedScreenshotResult = {
  screenshotFile?: string;
  screenshotBytes: number;
  screenshotReason?: string;
};

/** Built-in specs that must complete all five phases and save a frame. */
export const BUILT_IN_DRIVER_SPECS: ReadonlySet<string> = new Set([
  "tests/launch.spec.ts",
  "tests/inspect.spec.ts",
  "tests/profile.spec.ts",
  "tests/web-signin.spec.ts",
]);

function _sanitizeOptionalText(
  options: Readonly<{
    value: string | undefined;
    homeDir?: string;
    repoRoot?: string;
  }>,
): string | undefined {
  return options.value === undefined
    ? undefined
    : sanitizeDriverText(options.value, {
        homeDir: options.homeDir,
        repoRoot: options.repoRoot,
      });
}

function _sanitizeEvidenceRecord(
  options: Readonly<{
    evidence: DriverRunEvidence;
    homeDir?: string;
    repoRoot?: string;
  }>,
): DriverRunEvidence {
  const { evidence, homeDir, repoRoot } = options;
  return {
    ...evidence,
    spec: sanitizeDriverText(evidence.spec, { homeDir, repoRoot }),
    screenshotFile: _sanitizeOptionalText({
      value: evidence.screenshotFile,
      homeDir,
      repoRoot,
    }),
    screenshotReason: _sanitizeOptionalText({
      value: evidence.screenshotReason,
      homeDir,
      repoRoot,
    }),
    activeState: _sanitizeOptionalText({
      value: evidence.activeState,
      homeDir,
      repoRoot,
    }),
    observedTextBefore: _sanitizeOptionalText({
      value: evidence.observedTextBefore,
      homeDir,
      repoRoot,
    }),
    observedText: _sanitizeOptionalText({
      value: evidence.observedText,
      homeDir,
      repoRoot,
    }),
    error: _sanitizeOptionalText({ value: evidence.error, homeDir, repoRoot }),
    logs: evidence.logs.map((line) => {
      return sanitizeDriverText(line, { homeDir, repoRoot });
    }),
  };
}

/**
 * Returns whether an interactive desktop inspection run should execute its
 * typing step.
 */
export function shouldRunInspectTypeStep(
  options: Readonly<{
    clickSelector?: string;
    typeSelector?: string;
    typeText?: string;
  }>,
): boolean {
  return !(
    options.clickSelector !== undefined &&
    options.typeSelector === undefined &&
    options.typeText === undefined
  );
}

/** Checks that all five built-in lifecycle phases appear in order. */
export function hasOrderedBuiltInPhases(
  phases: readonly DriverRunPhase[],
): boolean {
  return (
    DRIVER_RUN_PHASES.reduce((lastIdx, phase) => {
      if (lastIdx === -2) {
        return -2;
      }
      const nextIdx = phases.indexOf(phase, lastIdx + 1);
      return nextIdx === -1 ? -2 : nextIdx;
    }, -1) >= 0
  );
}

/** Appends a lifecycle phase while preserving unique chronological order. */
export function appendEvidencePhase(
  phases: readonly DriverRunPhase[],
  phase: DriverRunPhase,
): DriverRunPhase[] {
  return phases.includes(phase) ? [...phases] : [...phases, phase];
}

/** Creates the initial launch-phase evidence record before spawning a run. */
export function makeInitialEvidence(
  options: Readonly<InitialEvidenceOptions>,
): DriverRunEvidence {
  return {
    status: "running",
    target: options.target,
    flavor: options.flavor,
    spec: options.spec,
    port: options.port,
    exitCode: undefined,
    phases: ["launch"],
    finalPhase: "launch",
    connected: false,
    passedTests: 0,
    failedTests: 0,
    screenshotFile: undefined,
    screenshotBytes: 0,
    screenshotReason: undefined,
    activeState: undefined,
    observedText: undefined,
    error: undefined,
    logs: [],
    startedAt: new Date().toISOString(),
    finishedAt: undefined,
  };
}

/** Reads `evidence.json` from an evidence directory when present. */
export async function readEvidenceReport(
  evidenceDir: string,
): Promise<DriverRunEvidence | undefined> {
  try {
    const raw = await readFile(
      join(evidenceDir, EVIDENCE_REPORT_FILENAME),
      "utf8",
    );
    return JSON.parse(raw) as DriverRunEvidence;
  } catch {
    return undefined;
  }
}

/** Atomically writes a sanitized `evidence.json` into an evidence directory. */
export async function writeEvidenceReport(
  options: Readonly<{
    evidenceDir: string;
    evidence: DriverRunEvidence;
    homeDir?: string;
    repoRoot?: string;
  }>,
): Promise<DriverRunEvidence> {
  await mkdir(options.evidenceDir, { recursive: true });
  const sanitized = _sanitizeEvidenceRecord({
    evidence: options.evidence,
    homeDir: options.homeDir,
    repoRoot: options.repoRoot,
  });
  const targetPath = join(options.evidenceDir, EVIDENCE_REPORT_FILENAME);
  const tempPath = join(
    options.evidenceDir,
    `.evidence.${process.pid}.${randomUUID()}.tmp`,
  );
  await writeFile(
    tempPath,
    `${JSON.stringify(sanitized, undefined, 2)}\n`,
    "utf8",
  );
  await rename(tempPath, targetPath);
  return sanitized;
}

/** Options for merging updated fields into an existing `evidence.json`. */
export type UpdateEvidenceOptions = {
  evidenceDir: string;
  patch: Partial<DriverRunEvidence>;
  addPhase?: DriverRunPhase;
  homeDir?: string;
  repoRoot?: string;
};

/** Merges fields and an optional phase into an existing `evidence.json`. */
export async function updateEvidenceReport(
  options: Readonly<UpdateEvidenceOptions>,
): Promise<DriverRunEvidence> {
  const existing =
    (await readEvidenceReport(options.evidenceDir)) ??
    makeInitialEvidence({
      target: "unknown",
      flavor: "driver",
      spec: "unknown",
      port: 0,
    });
  const mergedPhases =
    options.addPhase !== undefined
      ? appendEvidencePhase(existing.phases, options.addPhase)
      : [...existing.phases];
  const finalPhase =
    options.patch.finalPhase ??
    mergedPhases[mergedPhases.length - 1] ??
    "launch";
  return writeEvidenceReport({
    evidenceDir: options.evidenceDir,
    evidence: {
      ...existing,
      ...options.patch,
      phases: mergedPhases,
      finalPhase,
    },
    homeDir: options.homeDir,
    repoRoot: options.repoRoot,
  });
}
