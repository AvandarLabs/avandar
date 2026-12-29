/*
 * Evidence types, env var keys, secret/path sanitization, and atomic report
 * persistence shared by the desktop driver runner, WDIO config, and specs.
 */

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/** Environment variable names passed per run from `runApp` to WDIO. */
export const DRIVER_RUN_ENV = {
  binaryPath: "AVANDAR_DRIVER_BINARY",
  port: "AVANDAR_DRIVER_PORT",
  specPath: "AVANDAR_DRIVER_SPEC",
  userDir: "AVANDAR_DRIVER_USER_DIR",
  wdioLogDir: "AVANDAR_DRIVER_WDIO_LOG_DIR",
  evidenceDir: "AVANDAR_DRIVER_EVIDENCE_DIR",
  startTimeoutMs: "AVANDAR_DRIVER_START_TIMEOUT_MS",
  waitforTimeoutMs: "AVANDAR_DRIVER_WAITFOR_TIMEOUT_MS",
  mochaTimeoutMs: "AVANDAR_DRIVER_MOCHA_TIMEOUT_MS",
  inspectReadSelector: "AVANDAR_INSPECT_READ_SELECTOR",
  inspectClickSelector: "AVANDAR_INSPECT_CLICK_SELECTOR",
  inspectTypeSelector: "AVANDAR_INSPECT_TYPE_SELECTOR",
  inspectTypeText: "AVANDAR_INSPECT_TYPE_TEXT",
  inspectScreenshotName: "AVANDAR_INSPECT_SCREENSHOT_NAME",
} as const;

/** Filename for the structured evidence report in an evidence directory. */
export const EVIDENCE_REPORT_FILENAME = "evidence.json";

/** Filename for sanitized process logs in an evidence directory. */
export const PROCESS_LOG_FILENAME = "process.log";

/** Default filename for captured WebDriver screenshots. */
export const DEFAULT_SCREENSHOT_FILENAME = "screenshot.png";

/** Lifecycle phases recorded in order during a desktop driver run. */
export type DriverRunPhase =
  | "launch"
  | "connect"
  | "ready"
  | "interact"
  | "complete";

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
  screenshotFile: string | undefined;
  screenshotBytes: number;
  screenshotReason: string | undefined;
  activeState: string | undefined;
  observedText: string | undefined;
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

const AUTH_HEADER_PATTERN =
  /\b(Authorization\s*:\s*)(?:(?:Bearer|Basic)\s+)?[^\s"',;\r\n]+/gi;
const BEARER_OR_BASIC_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g;
const CREDENTIALED_URL_PATTERN =
  /(\b(?:https?|wss?|postgres(?:ql)?|ftp):\/\/)[^/\s:@]+:[^/\s@]+@/gi;
const SENSITIVE_QUERY_PATTERN =
  /([?&](?:token|access_token|refresh_token|id_token|apikey|api_key|secret|password|passwd|code|key|client_secret)=)[^&\s"'#]+/gi;
const SENSITIVE_PAIR_PATTERN =
  /((?:"|')?(?:password|passwd|secret|client_secret|access_token|refresh_token|session_token|api_key|apikey|anon_key|service_role_key|token|cookie|set-cookie)(?:"|')?\s*[:=]\s*(?:"|')?)([^"'\s,;}\]]+)/gi;
const MAC_OR_LINUX_HOME_PATTERN = /\/(?:Users|home)\/[^/\s"'\\:]+/g;
const WINDOWS_HOME_PATTERN = /[A-Za-z]:\\Users\\[^\\\s"':]+/g;
const REGEX_META_PATTERN = /[.*+?^${}()|[\]\\]/g;

function _escapeRegExp(value: string): string {
  return value.replace(REGEX_META_PATTERN, "\\$&");
}

function _redactLiteralValues(
  options: Readonly<{
    text: string;
    values: readonly string[];
    replacement: string;
  }>,
): string {
  return options.values.reduce((current, candidate) => {
    if (candidate.length === 0) {
      return current;
    }
    const matcher = new RegExp(_escapeRegExp(candidate), "g");
    return current.replace(matcher, options.replacement);
  }, options.text);
}

function _sanitizeOptionalText(
  options: Readonly<{ value: string | undefined; homeDir?: string }>,
): string | undefined {
  if (options.value === undefined) {
    return undefined;
  }
  return sanitizeDriverText(options.value, { homeDir: options.homeDir });
}

function _sanitizeEvidenceRecord(
  options: Readonly<{ evidence: DriverRunEvidence; homeDir?: string }>,
): DriverRunEvidence {
  const { evidence, homeDir } = options;
  return {
    ...evidence,
    spec: sanitizeDriverText(evidence.spec, { homeDir }),
    screenshotFile: _sanitizeOptionalText({
      value: evidence.screenshotFile,
      homeDir,
    }),
    screenshotReason: _sanitizeOptionalText({
      value: evidence.screenshotReason,
      homeDir,
    }),
    activeState: _sanitizeOptionalText({
      value: evidence.activeState,
      homeDir,
    }),
    observedText: _sanitizeOptionalText({
      value: evidence.observedText,
      homeDir,
    }),
    error: _sanitizeOptionalText({ value: evidence.error, homeDir }),
    logs: evidence.logs.map((line) => {
      return sanitizeDriverText(line, { homeDir });
    }),
  };
}

/** Strips tokens, credentials, and private home paths from diagnostic text. */
export function sanitizeDriverText(
  text: string,
  options: Readonly<{
    homeDir?: string;
    extraRedactions?: readonly string[];
  }> = {},
): string {
  const activeHome = options.homeDir ?? homedir();
  const withHomeRedacted = _redactLiteralValues({
    text,
    values: [activeHome],
    replacement: "<home>",
  })
    .replace(MAC_OR_LINUX_HOME_PATTERN, "<home>")
    .replace(WINDOWS_HOME_PATTERN, "<home>");
  const withExtrasRedacted = _redactLiteralValues({
    text: withHomeRedacted,
    values: options.extraRedactions ?? [],
    replacement: "[REDACTED]",
  });
  return withExtrasRedacted
    .replace(AUTH_HEADER_PATTERN, "$1[REDACTED]")
    .replace(BEARER_OR_BASIC_PATTERN, "$1 [REDACTED]")
    .replace(JWT_PATTERN, "[REDACTED_JWT]")
    .replace(CREDENTIALED_URL_PATTERN, "$1[REDACTED]@")
    .replace(SENSITIVE_QUERY_PATTERN, "$1[REDACTED]")
    .replace(SENSITIVE_PAIR_PATTERN, "$1[REDACTED]");
}

/** Appends a lifecycle phase while preserving unique chronological order. */
export function appendEvidencePhase(
  phases: readonly DriverRunPhase[],
  phase: DriverRunPhase,
): DriverRunPhase[] {
  if (phases.includes(phase)) {
    return [...phases];
  }
  return [...phases, phase];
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
  }>,
): Promise<DriverRunEvidence> {
  await mkdir(options.evidenceDir, { recursive: true });
  const sanitized = _sanitizeEvidenceRecord({
    evidence: options.evidence,
    homeDir: options.homeDir,
  });
  const targetPath = join(options.evidenceDir, EVIDENCE_REPORT_FILENAME);
  const tempPath = join(
    options.evidenceDir,
    `.evidence.${process.pid}.${Date.now()}.tmp`,
  );
  await writeFile(
    tempPath,
    `${JSON.stringify(sanitized, undefined, 2)}\n`,
    "utf8",
  );
  await rename(tempPath, targetPath);
  return sanitized;
}

/** Merges fields and an optional phase into an existing `evidence.json`. */
export async function updateEvidenceReport(
  options: Readonly<{
    evidenceDir: string;
    patch: Partial<DriverRunEvidence>;
    addPhase?: DriverRunPhase;
    homeDir?: string;
  }>,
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
  const nextEvidence: DriverRunEvidence = {
    ...existing,
    ...options.patch,
    phases: mergedPhases,
    finalPhase,
  };
  return writeEvidenceReport({
    evidenceDir: options.evidenceDir,
    evidence: nextEvidence,
    homeDir: options.homeDir,
  });
}
