/*
 * Evidence types, env var keys, secret/SQL/path sanitization, and atomic
 * report persistence shared across desktop driver modules.
 */

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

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
  passedTests: number;
  failedTests: number;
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

/** Outcome of decoding, validating, and saving a PNG screenshot payload. */
export type SavedScreenshotResult = {
  screenshotFile?: string;
  screenshotBytes: number;
  screenshotReason?: string;
};

const COOKIE_HEADER_PATTERN = /\b((?:Set-)?Cookie\s*:\s*)[^\r\n]+/gi;
const AUTH_HEADER_PATTERN =
  /\b(Authorization\s*:\s*)(?:(?:Bearer|Basic)\s+)?[^\s"',;\r\n]+/gi;
const BEARER_OR_BASIC_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}/gi;
const JWT_PATTERN =
  /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g;
const CREDENTIALED_URL_PATTERN =
  /(\b(?:https?|wss?|postgres(?:ql)?|ftp):\/\/)[^/\s:@]+:[^/\s@]+@/gi;
const SENSITIVE_QUERY_PATTERN =
  /([?&](?:token|access_token|refresh_token|id_token|apikey|api_key|secret|password|passwd|code|key|client_secret)=)[^&\s"'#]+/gi;
const SENSITIVE_KEY_LIST =
  "password|passwd|secret|client_secret|access_token|refresh_token|session_token|api_key|apikey|anon_key|service_role_key|token|cookie|set-cookie";
const DOUBLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*")((?:\\\\.|[^"\\\\\\r\\n])+)(")`,
  "gi",
);
const SINGLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*')((?:\\\\.|[^'\\\\\\r\\n])+)(')`,
  "gi",
);
const UNQUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*)([^"'\\s,;}\\]\\r\\n]+)`,
  "gi",
);
const SQL_STATEMENT_PATTERNS: readonly RegExp[] = [
  /\bWITH\s+(?:RECURSIVE\s+)?[`"[\w.]+\s+AS\s*\([^\r\n;]+;?/gi,
  /\bSELECT\s+[^\r\n;]+?\bFROM\s+[^\r\n;]+;?/gi,
  /\b(?:INSERT(?:\s+OR\s+\w+)?|REPLACE)\s+INTO\s+[^\r\n;]+;?/gi,
  /\bUPDATE\s+[`"[\w.]+\s+SET\s+[^\r\n;]+;?/gi,
  /\bDELETE\s+FROM\s+[^\r\n;]+;?/gi,
  /\b(?:CREATE|ALTER|DROP)\s+(?:TEMP(?:ORARY)?\s+)?(?:TABLE|INDEX|VIEW|TRIGGER|SCHEMA|FUNCTION|POLICY)\b[^\r\n;]*;?/gi,
  /\bPRAGMA\s+[A-Za-z0-9_.]+\s*(?:=|\()[^\r\n;]*;?/gi,
];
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

/** Strips tokens, credentials, SQL, and private home paths from log text. */
export function sanitizeDriverText(
  text: string,
  options: Readonly<{
    homeDir?: string;
    extraRedactions?: readonly string[];
  }> = {},
): string {
  const activeHome = options.homeDir ?? homedir();
  const withPathsRedacted = _redactLiteralValues({
    text,
    values: [activeHome],
    replacement: "<home>",
  })
    .replace(MAC_OR_LINUX_HOME_PATTERN, "<home>")
    .replace(WINDOWS_HOME_PATTERN, "<home>");
  const withExtrasRedacted = _redactLiteralValues({
    text: withPathsRedacted,
    values: options.extraRedactions ?? [],
    replacement: "[REDACTED]",
  });
  const withSecretsRedacted = withExtrasRedacted
    .replace(COOKIE_HEADER_PATTERN, "$1[REDACTED]")
    .replace(AUTH_HEADER_PATTERN, "$1[REDACTED]")
    .replace(BEARER_OR_BASIC_PATTERN, "$1 [REDACTED]")
    .replace(JWT_PATTERN, "[REDACTED_JWT]")
    .replace(CREDENTIALED_URL_PATTERN, "$1[REDACTED]@")
    .replace(SENSITIVE_QUERY_PATTERN, "$1[REDACTED]")
    .replace(DOUBLE_QUOTED_SECRET_PATTERN, "$1[REDACTED]$3")
    .replace(SINGLE_QUOTED_SECRET_PATTERN, "$1[REDACTED]$3")
    .replace(UNQUOTED_SECRET_PATTERN, "$1[REDACTED]");
  return SQL_STATEMENT_PATTERNS.reduce((current, pattern) => {
    return current.replace(pattern, "[REDACTED_SQL]");
  }, withSecretsRedacted);
}

/** Built-in specs that must complete all five phases and save a frame. */
export const BUILT_IN_DRIVER_SPECS: ReadonlySet<string> = new Set([
  "tests/launch.spec.ts",
  "tests/inspect.spec.ts",
]);

const BUILT_IN_PHASES: readonly DriverRunPhase[] = [
  "launch", "connect", "ready", "interact", "complete",
];

/** Checks that all five built-in lifecycle phases appear in order. */
export function hasOrderedBuiltInPhases(
  phases: readonly DriverRunPhase[],
): boolean {
  return (
    BUILT_IN_PHASES.reduce((lastIdx, phase) => {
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
  return writeEvidenceReport({
    evidenceDir: options.evidenceDir,
    evidence: {
      ...existing,
      ...options.patch,
      phases: mergedPhases,
      finalPhase,
    },
    homeDir: options.homeDir,
  });
}
