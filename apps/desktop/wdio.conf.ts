/*
 * WebdriverIO configuration for driving the staged desktop `.app` with the
 * embedded WebDriver provider and per-run isolated environment variables.
 */

import { browser } from "@wdio/globals";
import {
  DRIVER_RUN_ENV,
  FAILURE_SCREENSHOT_FILENAME,
  readEvidenceReport,
  sanitizeDriverText,
  updateEvidenceReport,
} from "./scripts/driver/driverEvidenceHelpers";
import { makeIsolatedUserHomeEnv } from "./scripts/driver/driverIsolationHelpers";
import { decodeAndSavePngScreenshot } from "./scripts/driver/driverScreenshotHelpers";
import { HIDDEN_RUN_INPUT_ENV } from "./scripts/driver/makeStandinProcessEnv";
import type { SavedScreenshotResult } from "./scripts/driver/driverEvidenceHelpers";
import type {
  TauriCapabilities,
  TauriServiceOptions,
} from "@wdio/tauri-service";

/** Minimal browser commands used by WDIO lifecycle hooks. */
export type WdioHookBrowser = {
  getWindowHandle: () => Promise<string>;
  switchToWindow: (handle: string) => Promise<void>;
  takeScreenshot: () => Promise<string>;
};

/** Subset of the WDIO testrunner configuration used for desktop driver runs. */
export type DesktopWdioConfig = {
  runner: "local";
  specs: string[];
  maxInstances: number;
  maxInstancesPerCapability: number;
  capabilities: TauriCapabilities[];
  services: Array<[string, TauriServiceOptions]>;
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
  beforeTest: () => Promise<void>;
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

type WdioHookContext = {
  parsed: Readonly<ParsedWdioRunEnv>;
  sessionBrowser: Readonly<WdioHookBrowser>;
};

const DEFAULT_START_TIMEOUT_MS = 30000;
const DEFAULT_WAITFOR_TIMEOUT_MS = 15000;
const DEFAULT_MOCHA_TIMEOUT_MS = 45000;
const STATUS_POLL_TIMEOUT_MS = 2000;

function _parseEnvPositiveInt(
  options: Readonly<{ rawValue: string | undefined; fallback: number }>,
): number {
  const parsed = Number(options.rawValue);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : options.fallback;
}

function _readWdioRunEnv(env: Readonly<NodeJS.ProcessEnv>): ParsedWdioRunEnv {
  const rawPort = Number(env[DRIVER_RUN_ENV.port]);
  const port =
    Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 0;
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
    env: {
      ...makeIsolatedUserHomeEnv({
        userDir: parsed.userDir,
        includeTauriDataDir: true,
      }),
      ...HIDDEN_RUN_INPUT_ENV,
    },
  };
}

async function _recordFailureEvidence(
  options: Readonly<{
    evidenceDir: string;
    errorMessage: string;
    failedTests: number;
    screenshot: Readonly<SavedScreenshotResult>;
  }>,
): Promise<void> {
  await updateEvidenceReport({
    evidenceDir: options.evidenceDir,
    patch: {
      status: "failed",
      failedTests: options.failedTests,
      screenshotFile: options.screenshot.screenshotFile,
      screenshotBytes: options.screenshot.screenshotBytes,
      screenshotReason: options.screenshot.screenshotReason,
      error: options.errorMessage,
    },
  });
}

function _buildUnavailableScreenshot(
  captureError: unknown,
): SavedScreenshotResult {
  const reason =
    captureError instanceof Error ? captureError.message : String(captureError);
  return {
    screenshotFile: undefined,
    screenshotBytes: 0,
    screenshotReason: sanitizeDriverText(
      `Screenshot unavailable after failure: ${reason}`,
    ),
  };
}

async function _captureFailureEvidence(
  options: Readonly<{
    evidenceDir: string;
    error: unknown;
    failedTests: number;
    sessionBrowser: Readonly<WdioHookBrowser>;
  }>,
): Promise<void> {
  const { evidenceDir } = options;
  const errorMessage =
    options.error instanceof Error
      ? options.error.message
      : String(options.error ?? "Test failed");
  try {
    const base64Png = await options.sessionBrowser.takeScreenshot();
    const saved = await decodeAndSavePngScreenshot({
      base64Png,
      evidenceDir,
      filename: FAILURE_SCREENSHOT_FILENAME,
      fallbackFilename: FAILURE_SCREENSHOT_FILENAME,
    });
    await _recordFailureEvidence({
      evidenceDir,
      errorMessage,
      failedTests: options.failedTests,
      screenshot: saved,
    });
  } catch (captureError: unknown) {
    await _recordFailureEvidence({
      evidenceDir,
      errorMessage,
      failedTests: options.failedTests,
      screenshot: _buildUnavailableScreenshot(captureError),
    });
  }
}

function _makeWindowPinHook(
  sessionBrowser: Readonly<WdioHookBrowser>,
): () => Promise<void> {
  let windowFocusPinned = false;
  return async () => {
    if (windowFocusPinned) {
      return;
    }
    // Pin the active window handle once so tauri-service suppresses its
    // per-command focus probe when the optional JS bridge plugin is absent.
    const handle = await sessionBrowser.getWindowHandle();
    await sessionBrowser.switchToWindow(handle);
    windowFocusPinned = true;
  };
}

function _makeAfterTestHook(
  options: Readonly<WdioHookContext>,
): DesktopWdioConfig["afterTest"] {
  return async (_test, _context, result) => {
    if (options.parsed.evidenceDir.length === 0) {
      return;
    }
    const current = await readEvidenceReport(options.parsed.evidenceDir);
    if (result.passed === true && result.error === undefined) {
      await updateEvidenceReport({
        evidenceDir: options.parsed.evidenceDir,
        patch: { passedTests: (current?.passedTests ?? 0) + 1 },
      });
      return;
    }
    await _captureFailureEvidence({
      evidenceDir: options.parsed.evidenceDir,
      error: result.error,
      failedTests: (current?.failedTests ?? 0) + 1,
      sessionBrowser: options.sessionBrowser,
    });
  };
}

function _makeWdioHooks(
  options: Readonly<WdioHookContext>,
): Pick<
  DesktopWdioConfig,
  "onPrepare" | "before" | "beforeTest" | "afterTest"
> {
  return {
    onPrepare: async () => {
      _assertRequiredRunEnv(options.parsed);
      await updateEvidenceReport({
        evidenceDir: options.parsed.evidenceDir,
        addPhase: "launch",
        patch: {},
      });
    },
    before: async () => {
      if (options.parsed.evidenceDir.length === 0) {
        return;
      }
      await updateEvidenceReport({
        evidenceDir: options.parsed.evidenceDir,
        addPhase: "connect",
        patch: { connected: true },
      });
    },
    beforeTest: _makeWindowPinHook(options.sessionBrowser),
    afterTest: _makeAfterTestHook(options),
  };
}

/**
 * Builds a per-run WDIO configuration from isolated runner env variables.
 * Called by the exported `config` at module load and by unit tests injecting
 * a mock `sessionBrowser`.
 */
export function makeWdioConfig(
  env: Readonly<NodeJS.ProcessEnv>,
  options: Readonly<{ sessionBrowser?: Readonly<WdioHookBrowser> }> = {},
): DesktopWdioConfig {
  const parsed = _readWdioRunEnv(env);
  const sessionBrowser = options.sessionBrowser ?? {
    getWindowHandle: () => {
      return browser.getWindowHandle();
    },
    switchToWindow: (handle: string) => {
      return browser.switchToWindow(handle);
    },
    takeScreenshot: () => {
      return browser.takeScreenshot();
    },
  };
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
    ..._makeWdioHooks({ parsed, sessionBrowser }),
  };
}

/** Active WebdriverIO configuration loaded by `wdio run wdio.conf.ts`. */
export const config: DesktopWdioConfig = makeWdioConfig(process.env);
