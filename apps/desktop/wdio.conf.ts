/*
 * WebdriverIO configuration for driving the staged desktop `.app` with the
 * embedded WebDriver provider and per-run isolated environment variables.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { browser } from "@wdio/globals";
import {
  DEFAULT_SCREENSHOT_FILENAME,
  DRIVER_RUN_ENV,
  readEvidenceReport,
  sanitizeDriverText,
  updateEvidenceReport,
} from "./scripts/driver/driverEvidenceHelpers";
import type {
  TauriCapabilities,
  TauriServiceOptions,
} from "@wdio/tauri-service";

/** Subset of the WDIO testrunner configuration used for desktop driver runs. */
export type DesktopWdioConfig = {
  runner: "local";
  specs: string[];
  maxInstances: number;
  maxInstancesPerCapability: number;
  capabilities: TauriCapabilities[];
  services: [string, TauriServiceOptions][];
  framework: "mocha";
  mochaOpts: {
    ui: "bdd";
    timeout: number;
  };
  reporters: ["spec"];
  logLevel: "error" | "warn" | "info" | "debug" | "trace" | "silent";
  bail: number;
  outputDir: string | undefined;
  waitforTimeout: number;
  connectionRetryTimeout: number;
  connectionRetryCount: number;
  onPrepare: () => Promise<void>;
  before: () => Promise<void>;
  afterTest: (
    test: unknown,
    context: unknown,
    result: Readonly<{ error?: unknown; passed: boolean }>,
  ) => Promise<void>;
};

type ParsedWdioRunEnv = {
  binaryPath: string;
  port: number;
  specPath: string;
  userDir: string;
  wdioLogDir: string | undefined;
  evidenceDir: string;
  startTimeoutMs: number;
  waitforTimeoutMs: number;
  mochaTimeoutMs: number;
};

const DEFAULT_START_TIMEOUT_MS = 30000;
const DEFAULT_WAITFOR_TIMEOUT_MS = 15000;
const DEFAULT_MOCHA_TIMEOUT_MS = 45000;
const STATUS_POLL_TIMEOUT_MS = 2000;

function _parseEnvPositiveInt(
  options: Readonly<{ rawValue: string | undefined; fallback: number }>,
): number {
  const parsed = Number(options.rawValue);
  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed;
  }
  return options.fallback;
}

function _readWdioRunEnv(
  env: Readonly<NodeJS.ProcessEnv>,
): ParsedWdioRunEnv {
  const rawPort = Number(env[DRIVER_RUN_ENV.port]);
  const port =
    Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535
      ? rawPort
      : 0;
  return {
    binaryPath: env[DRIVER_RUN_ENV.binaryPath] ?? "",
    port,
    specPath: env[DRIVER_RUN_ENV.specPath] ?? "",
    userDir: env[DRIVER_RUN_ENV.userDir] ?? "",
    wdioLogDir: env[DRIVER_RUN_ENV.wdioLogDir],
    evidenceDir: env[DRIVER_RUN_ENV.evidenceDir] ?? "",
    startTimeoutMs: _parseEnvPositiveInt({
      rawValue: env[DRIVER_RUN_ENV.startTimeoutMs],
      fallback: DEFAULT_START_TIMEOUT_MS,
    }),
    waitforTimeoutMs: _parseEnvPositiveInt({
      rawValue: env[DRIVER_RUN_ENV.waitforTimeoutMs],
      fallback: DEFAULT_WAITFOR_TIMEOUT_MS,
    }),
    mochaTimeoutMs: _parseEnvPositiveInt({
      rawValue: env[DRIVER_RUN_ENV.mochaTimeoutMs],
      fallback: DEFAULT_MOCHA_TIMEOUT_MS,
    }),
  };
}

function _assertRequiredRunEnv(parsed: Readonly<ParsedWdioRunEnv>): void {
  if (parsed.binaryPath.length === 0) {
    throw new Error(
      `Missing required ${DRIVER_RUN_ENV.binaryPath}; invoke via driver:run`,
    );
  }
  if (parsed.port <= 0) {
    throw new Error(
      `Missing valid ${DRIVER_RUN_ENV.port}; invoke via driver:run`,
    );
  }
  if (parsed.specPath.length === 0) {
    throw new Error(
      `Missing required ${DRIVER_RUN_ENV.specPath}; invoke via driver:run`,
    );
  }
  if (parsed.userDir.length === 0) {
    throw new Error(
      `Missing required ${DRIVER_RUN_ENV.userDir}; invoke via driver:run`,
    );
  }
  if (parsed.evidenceDir.length === 0) {
    throw new Error(
      `Missing required ${DRIVER_RUN_ENV.evidenceDir}; invoke via driver:run`,
    );
  }
}

function _buildIsolatedAppEnv(userDir: string): Record<string, string> {
  if (userDir.length === 0) {
    return {};
  }
  return {
    HOME: userDir,
    TAURI_DATA_DIR: userDir,
    XDG_DATA_HOME: join(userDir, "data"),
    XDG_CONFIG_HOME: join(userDir, "config"),
    XDG_CACHE_HOME: join(userDir, "cache"),
    TMPDIR: join(userDir, "tmp"),
  };
}

async function _captureFailureEvidence(
  options: Readonly<{ evidenceDir: string; error: unknown }>,
): Promise<void> {
  const existing = await readEvidenceReport(options.evidenceDir);
  const errorMessage =
    options.error instanceof Error
      ? options.error.message
      : String(options.error ?? "Test failed");
  if ((existing?.screenshotBytes ?? 0) > 0) {
    await updateEvidenceReport({
      evidenceDir: options.evidenceDir,
      patch: { status: "failed", error: errorMessage },
    });
    return;
  }
  try {
    const base64Png = await browser.takeScreenshot();
    const pngBytes = Buffer.from(base64Png, "base64");
    await mkdir(options.evidenceDir, { recursive: true });
    await writeFile(
      join(options.evidenceDir, DEFAULT_SCREENSHOT_FILENAME),
      pngBytes,
    );
    await updateEvidenceReport({
      evidenceDir: options.evidenceDir,
      patch: {
        status: "failed",
        screenshotFile: DEFAULT_SCREENSHOT_FILENAME,
        screenshotBytes: pngBytes.length,
        screenshotReason: undefined,
        error: errorMessage,
      },
    });
  } catch (captureError: unknown) {
    const reason =
      captureError instanceof Error
        ? captureError.message
        : String(captureError);
    await updateEvidenceReport({
      evidenceDir: options.evidenceDir,
      patch: {
        status: "failed",
        screenshotBytes: 0,
        screenshotReason: sanitizeDriverText(
          `Screenshot unavailable after failure: ${reason}`,
        ),
        error: errorMessage,
      },
    });
  }
}

function _makeServiceOptions(
  parsed: Readonly<ParsedWdioRunEnv>,
): TauriServiceOptions {
  return {
    driverProvider: "embedded",
    embeddedPort: parsed.port,
    startTimeout: parsed.startTimeoutMs,
    commandTimeout: parsed.waitforTimeoutMs,
    statusPollTimeout: STATUS_POLL_TIMEOUT_MS,
    captureBackendLogs: true,
    backendLogLevel: "trace",
    captureFrontendLogs: false,
    env: _buildIsolatedAppEnv(parsed.userDir),
  };
}

function _makeWdioHooks(
  parsed: Readonly<ParsedWdioRunEnv>,
): Pick<DesktopWdioConfig, "onPrepare" | "before" | "afterTest"> {
  return {
    onPrepare: async () => {
      _assertRequiredRunEnv(parsed);
      await updateEvidenceReport({
        evidenceDir: parsed.evidenceDir,
        addPhase: "launch",
        patch: {},
      });
    },
    before: async () => {
      if (parsed.evidenceDir.length === 0) {
        return;
      }
      await updateEvidenceReport({
        evidenceDir: parsed.evidenceDir,
        addPhase: "connect",
        patch: { connected: true },
      });
    },
    afterTest: async (_test, _context, result) => {
      if (result.passed || parsed.evidenceDir.length === 0) {
        return;
      }
      await _captureFailureEvidence({
        evidenceDir: parsed.evidenceDir,
        error: result.error,
      });
    },
  };
}

/** Builds a per-run WDIO configuration from isolated runner env variables. */
export function makeWdioConfig(
  env: Readonly<NodeJS.ProcessEnv>,
): DesktopWdioConfig {
  const parsed = _readWdioRunEnv(env);
  return {
    runner: "local",
    specs: parsed.specPath.length > 0 ? [parsed.specPath] : [],
    maxInstances: 1,
    maxInstancesPerCapability: 1,
    capabilities: [
      {
        browserName: "tauri",
        "tauri:options": { application: parsed.binaryPath },
      },
    ],
    services: [["@wdio/tauri-service", _makeServiceOptions(parsed)]],
    framework: "mocha",
    mochaOpts: { ui: "bdd", timeout: parsed.mochaTimeoutMs },
    reporters: ["spec"],
    logLevel: "warn",
    bail: 0,
    outputDir: parsed.wdioLogDir,
    waitforTimeout: parsed.waitforTimeoutMs,
    connectionRetryTimeout: Math.min(parsed.startTimeoutMs, 15000),
    connectionRetryCount: 1,
    ..._makeWdioHooks(parsed),
  };
}

/** Active WebdriverIO configuration loaded by `wdio run wdio.conf.ts`. */
export const config: DesktopWdioConfig = makeWdioConfig(process.env);
