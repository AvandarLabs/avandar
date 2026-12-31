/*
 * CLI argument parsing and host macOS target resolution shared by the
 * `driver:run` and `driver:inspect` scripts.
 */

import { realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { sanitizeDriverText } from "./driverEvidenceHelpers";
import { isPathWithinDirectory } from "./driverFileHelpers";
import {
  isDriverBuildFlavor,
  parseDriverTargetTriple,
} from "./driverStageHelpers";
import {
  DRIVER_SERVICE_NAME_BY_FLAG,
  makeDriverServiceEnv,
} from "./makeDriverServiceEnv";
import type { DriverRunEvidence } from "./driverEvidenceHelpers";
import type {
  DriverBuildFlavor,
  DriverTargetTriple,
} from "./driverStageHelpers";
import type { DriverServiceOverrides } from "./makeDriverServiceEnv";

/** Optional interactive controls forwarded to the inspect WebDriver spec. */
export type DriverInspectOptions = {
  readSelector?: string;
  clickSelector?: string;
  typeSelector?: string;
  typeText?: string;
  screenshotName?: string;
};

/** Parsed CLI options for the desktop driver run and inspect scripts. */
export type ParsedRunAppCliArgs = {
  mode: "run" | "inspect";
  target: DriverTargetTriple;
  spec: string;
  flavor: DriverBuildFlavor;
  evidenceDir?: string;
  startTimeoutMs?: number;
  runTimeoutMs?: number;
  inspect: DriverInspectOptions;
  services: DriverServiceOverrides;
};

type CliParseState = {
  mode: "run" | "inspect";
  target: string | undefined;
  spec: string | undefined;
  flavor: string;
  evidenceDir: string | undefined;
  startTimeoutMs: number | undefined;
  runTimeoutMs: number | undefined;
  inspect: DriverInspectOptions;
  services: DriverServiceOverrides;
  skipNext: boolean;
};

type FlagHandler = (
  options: Readonly<{ state: CliParseState; value: string }>,
) => void;

function _parsePositiveIntArg(
  options: Readonly<{ flag: string; rawValue: string }>,
): number {
  const parsed = Number(options.rawValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(
      `Expected a positive integer for ${options.flag}, got "${options.rawValue}"`,
    );
  }
  return parsed;
}

const VALUE_FLAG_HANDLERS: Readonly<Record<string, FlagHandler>> = {
  "--target": ({ state, value }) => {
    state.target = value;
  },
  "--spec": ({ state, value }) => {
    state.spec = value;
  },
  "--flavor": ({ state, value }) => {
    state.flavor = value;
  },
  "--evidence-dir": ({ state, value }) => {
    state.evidenceDir = value;
  },
  "--timeout-ms": ({ state, value }) => {
    state.runTimeoutMs = _parsePositiveIntArg({
      flag: "--timeout-ms",
      rawValue: value,
    });
  },
  "--start-timeout-ms": ({ state, value }) => {
    state.startTimeoutMs = _parsePositiveIntArg({
      flag: "--start-timeout-ms",
      rawValue: value,
    });
  },
  "--read-selector": ({ state, value }) => {
    state.inspect.readSelector = value;
  },
  "--click": ({ state, value }) => {
    state.inspect.clickSelector = value;
  },
  "--type-selector": ({ state, value }) => {
    state.inspect.typeSelector = value;
  },
  "--type-text": ({ state, value }) => {
    state.inspect.typeText = value;
  },
  "--screenshot-name": ({ state, value }) => {
    state.inspect.screenshotName = value;
  },
  ...Object.fromEntries(
    [...DRIVER_SERVICE_NAME_BY_FLAG].map(([flag, name]) => {
      const handler: FlagHandler = ({ state, value }) => {
        state.services[name] = value;
      };
      return [flag, handler];
    }),
  ),
};

function _extractFlagAndValue(
  options: Readonly<{
    tokens: readonly string[];
    token: string;
    index: number;
    state: CliParseState;
  }>,
): { handler: FlagHandler; value: string } | undefined {
  const eqIndex = options.token.indexOf("=");
  const flag = eqIndex > 0 ? options.token.slice(0, eqIndex) : options.token;
  const handler = VALUE_FLAG_HANDLERS[flag];
  if (!(flag in VALUE_FLAG_HANDLERS) || handler === undefined) {
    return undefined;
  }
  if (eqIndex > 0) {
    return { handler, value: options.token.slice(eqIndex + 1) };
  }
  const nextValue = options.tokens[options.index + 1];
  if (nextValue === undefined) {
    throw new Error(`Missing value for ${options.token}`);
  }
  options.state.skipNext = true;
  return { handler, value: nextValue };
}

function _applyRunCliToken(
  options: Readonly<{
    state: CliParseState;
    tokens: readonly string[];
    token: string;
    index: number;
  }>,
): void {
  const { state, token } = options;
  if (state.skipNext) {
    state.skipNext = false;
    return;
  }
  if (token === "--") {
    return;
  }
  if (token === "--inspect") {
    state.mode = "inspect";
    return;
  }
  const matched = _extractFlagAndValue(options);
  if (matched !== undefined) {
    matched.handler({ state, value: matched.value });
    return;
  }
  throw new Error(`Unknown driver:run argument: ${token}`);
}

function _assertSpecLexicalConfinement(
  options: Readonly<{ rawSpec: string; desktopDir: string }>,
): { testsDir: string; candidatePath: string } {
  if (options.rawSpec.length === 0 || options.rawSpec.includes("\0")) {
    throw new Error("Driver spec path must be a non-empty path");
  }
  const hasTraversal = options.rawSpec.split(/[\\/]/).some((segment) => {
    return segment === "..";
  });
  if (hasTraversal) {
    throw new Error(
      `Driver spec path must not contain traversal segments: ${options.rawSpec}`,
    );
  }
  const testsDir = resolve(options.desktopDir, "tests");
  const candidatePath = isAbsolute(options.rawSpec)
    ? resolve(options.rawSpec)
    : resolve(options.desktopDir, options.rawSpec);
  if (!isPathWithinDirectory({ parentDir: testsDir, candidatePath })) {
    throw new Error(
      `Driver spec path must stay inside apps/desktop/tests/: ${options.rawSpec}`,
    );
  }
  if (!candidatePath.endsWith(".spec.ts")) {
    throw new Error(
      `Driver spec path must end with .spec.ts: ${options.rawSpec}`,
    );
  }
  return { testsDir, candidatePath };
}

/** Validates that a spec resolves to an existing `.spec.ts` under tests. */
export async function validateDriverSpecPath(
  options: Readonly<{ spec: string; desktopDir: string }>,
): Promise<{ absoluteSpecPath: string; relativeSpecPath: string }> {
  const rawSpec = options.spec.trim();
  const { testsDir, candidatePath } = _assertSpecLexicalConfinement({
    rawSpec,
    desktopDir: options.desktopDir,
  });
  const specStats = await stat(candidatePath).catch(() => {
    return undefined;
  });
  if (specStats === undefined || !specStats.isFile()) {
    throw new Error(`Driver spec file does not exist: ${rawSpec}`);
  }
  const [realDesktopDir, realTestsDir, realSpecPath] = await Promise.all([
    realpath(options.desktopDir),
    realpath(testsDir),
    realpath(candidatePath),
  ]);
  if (
    !isPathWithinDirectory({
      parentDir: realTestsDir,
      candidatePath: realSpecPath,
    }) ||
    !realSpecPath.endsWith(".spec.ts")
  ) {
    throw new Error(
      `Driver spec path escapes apps/desktop/tests/ after symlink resolution: ${rawSpec}`,
    );
  }
  const relativeSpecPath = relative(realDesktopDir, realSpecPath)
    .split(sep)
    .join("/");
  return { absoluteSpecPath: realSpecPath, relativeSpecPath };
}

/** Returns the default macOS Rust target triple for a Node CPU architecture. */
export function getHostDriverTarget(
  arch: NodeJS.Architecture = process.arch,
): DriverTargetTriple {
  if (arch === "arm64") {
    return "aarch64-apple-darwin";
  }
  if (arch === "x64") {
    return "x86_64-apple-darwin";
  }
  throw new Error(
    `Unsupported host CPU architecture "${arch}" for macOS desktop driver`,
  );
}

const CLI_FAILURE_LOG_TAIL_LINES = 20;

function _formatDisplayPath(
  options: Readonly<{ targetPath: string; repoRoot: string }>,
): string {
  const rel = relative(resolve(options.repoRoot), resolve(options.targetPath));
  return rel.length > 0 && !rel.startsWith("..") && !isAbsolute(rel)
    ? rel.split(sep).join("/")
    : sanitizeDriverText(options.targetPath);
}

type CliRunSummaryOptions = {
  evidence: DriverRunEvidence | undefined;
  exitCode: number;
  evidenceDir: string;
  repoRoot: string;
};

function _getScreenshotSummaryLine(
  options: Readonly<CliRunSummaryOptions>,
): string | undefined {
  const { evidence } = options;
  if (
    evidence !== undefined &&
    evidence.screenshotBytes > 0 &&
    evidence.screenshotFile !== undefined
  ) {
    const shotPath = _formatDisplayPath({
      targetPath: join(options.evidenceDir, evidence.screenshotFile),
      repoRoot: options.repoRoot,
    });
    return `screenshot: ${shotPath} (${evidence.screenshotBytes} bytes)`;
  }
  return evidence?.screenshotReason !== undefined
    ? `screenshot: none (${evidence.screenshotReason})`
    : undefined;
}

/** Formats a concise sanitized CLI report from a completed run's evidence. */
export function formatCliRunSummary(
  options: Readonly<CliRunSummaryOptions>,
): string {
  const displayEvidenceDir = _formatDisplayPath({
    targetPath: options.evidenceDir,
    repoRoot: options.repoRoot,
  });
  const { evidence } = options;
  const status = options.exitCode === 0 ? "passed" : "failed";
  const failureLogLines =
    options.exitCode !== 0 && evidence !== undefined && evidence.logs.length > 0
      ? ["logs (tail):", ...evidence.logs.slice(-CLI_FAILURE_LOG_TAIL_LINES)]
      : [];
  const lines = [
    `desktop-driver ${status} (exit=${options.exitCode})`,
    `target: ${evidence?.target ?? "unknown"} | spec: ${evidence?.spec ?? "unknown"} | phase: ${evidence?.finalPhase ?? "launch"}`,
    `evidence: ${displayEvidenceDir}`,
    evidence?.activeState !== undefined
      ? `state: ${evidence.activeState}`
      : undefined,
    evidence?.observedTextBefore !== undefined &&
    evidence.observedTextBefore.length > 0
      ? `text-before: ${evidence.observedTextBefore}`
      : undefined,
    evidence?.observedText !== undefined && evidence.observedText.length > 0
      ? `text: ${evidence.observedText}`
      : undefined,
    evidence?.didTextChange !== undefined
      ? `text-changed: ${String(evidence.didTextChange)}`
      : undefined,
    _getScreenshotSummaryLine(options),
    evidence?.error !== undefined ? `error: ${evidence.error}` : undefined,
    ...failureLogLines,
  ].filter((line): line is string => {
    return line !== undefined;
  });
  return `${sanitizeDriverText(lines.join("\n"))}\n`;
}

function _parseCliState(argv: readonly string[]): CliParseState {
  const state: CliParseState = {
    mode: "run",
    target: undefined,
    spec: undefined,
    flavor: "driver",
    evidenceDir: undefined,
    startTimeoutMs: undefined,
    runTimeoutMs: undefined,
    inspect: {},
    services: {},
    skipNext: false,
  };
  argv.forEach((token, index) => {
    _applyRunCliToken({ state, tokens: argv, token, index });
  });
  return state;
}

/** Parses CLI arguments for `driver:run` and `driver:inspect`. */
export function parseRunAppCliArgs(
  argv: readonly string[],
  options: Readonly<{ arch?: NodeJS.Architecture }> = {},
): ParsedRunAppCliArgs {
  const state = _parseCliState(argv);
  const targetValue =
    state.target ??
    (state.mode === "inspect" ? getHostDriverTarget(options.arch) : undefined);
  if (targetValue === undefined || targetValue.length === 0) {
    throw new Error("Missing required --target <triple> argument");
  }
  const target = parseDriverTargetTriple(targetValue);
  const specValue =
    state.spec ??
    (state.mode === "inspect" ? "tests/inspect.spec.ts" : undefined);
  if (specValue === undefined || specValue.length === 0) {
    throw new Error("Missing required --spec <tests/name.spec.ts> argument");
  }
  if (!isDriverBuildFlavor(state.flavor)) {
    throw new Error(
      `Unsupported driver flavor "${state.flavor}". Expected driver or driver-crash`,
    );
  }
  // Refuse an address outside this computer before any other work starts.
  makeDriverServiceEnv(state.services);
  return {
    mode: state.mode,
    target,
    spec: specValue,
    flavor: state.flavor,
    evidenceDir: state.evidenceDir,
    startTimeoutMs: state.startTimeoutMs,
    runTimeoutMs: state.runTimeoutMs,
    inspect: state.inspect,
    services: state.services,
  };
}
