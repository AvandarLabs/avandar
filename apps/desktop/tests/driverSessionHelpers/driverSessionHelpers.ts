/*
 * Shared WebdriverIO interaction, phase-recording, and screenshot helpers
 * reused across desktop launch and inspect specs.
 */

import assert from "node:assert/strict";
import { $, browser } from "@wdio/globals";
import { BROWSER_LOGIN_SELECTORS } from "../../scripts/driver/browserLoginSelectors.constants";
import {
  DEFAULT_SCREENSHOT_FILENAME,
  DRIVER_RUN_ENV,
  sanitizeDriverText,
  updateEvidenceReport,
} from "../../scripts/driver/driverEvidenceHelpers";
import { decodeAndSavePngScreenshot } from "../../scripts/driver/driverScreenshotHelpers";
import type {
  DriverRunEvidence,
  DriverRunPhase,
  SavedScreenshotResult,
} from "../../scripts/driver/driverEvidenceHelpers";

/** Disposable non-credential email typed into anonymous sign-in inputs. */
export const DISPOSABLE_CHECK_EMAIL = "driver-check@example.invalid";

/** Disposable non-credential email used by default during inspect runs. */
export const DISPOSABLE_INSPECT_EMAIL = "driver-inspect@example.invalid";

const CONTINUE_LABEL = "Continue in your browser";
const WAITING_TITLE = "Waiting for the browser";
const ALERT_SELECTOR = '[role="alert"]';

/**
 * Resolved interactive parameters read from env by the interactive desktop
 * inspection spec.
 */
export type SessionInspectConfig = {
  readSelector: string;
  clickSelector: string | undefined;
  typeSelector: string | undefined;
  typeText: string | undefined;
  screenshotName: string;
};

/**
 * View of the WebdriverIO browser that can add a step to the end of its
 * session. Stopping the app earlier would fail the run, because the app also
 * answers the request that ends the session.
 */
export type DeleteSessionOverwrite = {
  overwriteCommand: (
    name: "deleteSession",
    callback: (deleteSession: () => Promise<unknown>) => Promise<unknown>,
  ) => void;
};

const DEFAULT_WAITFOR_TIMEOUT_MS = 15000;

/** Text that the fixtures of a driver build print at every start of the app. */
const APP_STARTED_TEXT = "avandar-driver: isolated observation";

/** Encoded JSON and the part after it, also in a token with another header. */
const JWT_PATTERN = /eyJ[\w-]+\.[\w-]+/;

function _getEvidenceDir(): string {
  return process.env[DRIVER_RUN_ENV.evidenceDir] ?? "";
}

/** Returns the bounded interaction timeout configured for this driver run. */
export function getSessionWaitforTimeoutMs(): number {
  const parsed = Number(process.env[DRIVER_RUN_ENV.waitforTimeoutMs]);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_WAITFOR_TIMEOUT_MS;
}

/** Records a phase transition and optional metadata into `evidence.json`. */
export async function recordSessionPhase(
  options: Readonly<{
    phase: DriverRunPhase;
    patch?: Partial<DriverRunEvidence>;
  }>,
): Promise<void> {
  const evidenceDir = _getEvidenceDir();
  if (evidenceDir.length === 0) {
    return;
  }
  await updateEvidenceReport({
    evidenceDir,
    addPhase: options.phase,
    patch: options.patch ?? {},
  });
}

/** Captures a validated PNG screenshot into the evidence dir. */
export async function captureSessionScreenshot(
  filename: string = DEFAULT_SCREENSHOT_FILENAME,
): Promise<SavedScreenshotResult> {
  const evidenceDir = _getEvidenceDir();
  try {
    const base64Png = await browser.takeScreenshot();
    const saved = await decodeAndSavePngScreenshot({
      base64Png,
      evidenceDir: evidenceDir.length > 0 ? evidenceDir : undefined,
      filename,
    });
    if (evidenceDir.length > 0) {
      await updateEvidenceReport({
        evidenceDir,
        patch: {
          screenshotFile: saved.screenshotFile,
          screenshotBytes: saved.screenshotBytes,
          screenshotReason: saved.screenshotReason,
        },
      });
    }
    return saved;
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    const reason = sanitizeDriverText(
      `Failed to capture screenshot: ${detail}`,
    );
    if (evidenceDir.length > 0) {
      await updateEvidenceReport({
        evidenceDir,
        patch: {
          screenshotFile: undefined,
          screenshotBytes: 0,
          screenshotReason: reason,
        },
      });
    }
    return { screenshotBytes: 0, screenshotReason: reason };
  }
}

/** Reads and trims rendered visible text from the target CSS selector. */
export async function readVisibleText(selector: string): Promise<string> {
  const element = await $(selector);
  await element.waitForExist({ timeout: getSessionWaitforTimeoutMs() });
  try {
    const rendered = await browser.execute((cssSelector: string) => {
      const node = document.querySelector(cssSelector);
      if (node === null) {
        return undefined;
      }
      const raw =
        node instanceof HTMLElement ? node.innerText : node.textContent;
      return raw ?? "";
    }, selector);
    if (typeof rendered === "string") {
      return rendered.replace(/\s+/g, " ").trim();
    }
  } catch {
    // Fall back to WebDriver getText when script execution is unavailable.
  }
  const text = await element.getText();
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Fails unless `log` is the output of a started app, without a JWT and without
 * any of `privateTexts`. Each private text has the name that a failure shows
 * instead of it.
 *
 * Use it in a spec that signs in, once for each app process of the run.
 */
export function assertAppLogIsPrivate(
  options: Readonly<{
    log: string;
    privateTexts: Readonly<Record<string, string>>;
  }>,
): void {
  const { log, privateTexts } = options;
  // An empty log would pass every check below.
  assert.ok(log.includes(APP_STARTED_TEXT), "The app did not print its start");
  assert.ok(!JWT_PATTERN.test(log), "The app log contains a JWT");
  Object.entries(privateTexts).forEach(([name, text]) => {
    assert.ok(!log.includes(text), `The app log contains ${name}`);
  });
}

/**
 * Fails when the window shows an alert, such as the one of a failed part or of
 * a sign-in that ended. The failure repeats the text of the alert.
 */
export async function assertNoAlert(): Promise<void> {
  const shown = (await $(ALERT_SELECTOR).isExisting())
    ? await readVisibleText(ALERT_SELECTOR)
    : undefined;
  assert.equal(shown, undefined, `Unexpected alert: ${shown}`);
}

/** Returns true when the given selector matches `document.activeElement`. */
export async function isSelectorFocused(selector: string): Promise<boolean> {
  return browser.execute((cssSelector: string) => {
    const node = document.querySelector(cssSelector);
    return node !== null && document.activeElement === node;
  }, selector);
}

/** Reads optional inspect actions from per-run environment variables. */
export function getInspectConfigFromEnv(
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): SessionInspectConfig {
  return {
    readSelector: env[DRIVER_RUN_ENV.inspectReadSelector] ?? "body",
    clickSelector: env[DRIVER_RUN_ENV.inspectClickSelector],
    typeSelector: env[DRIVER_RUN_ENV.inspectTypeSelector],
    typeText: env[DRIVER_RUN_ENV.inspectTypeText],
    screenshotName: env[DRIVER_RUN_ENV.inspectScreenshotName] ?? "inspect.png",
  };
}

type RenderSample = { state: string; elapsedMs: number };

const MISSING_FIRST_FRAME = "Missing first rendered desktop frame";

async function _readStartupSample() {
  return browser.execute(() => {
    return {
      frames: (window as Window & { __desktopFrames?: RenderSample[] })
        .__desktopFrames,
      visibility: document.visibilityState,
    };
  });
}

async function _waitForFirstFrame(timeout: number): Promise<void> {
  let visibility: DocumentVisibilityState | "unknown" = "unknown";
  try {
    await browser.waitUntil(
      async () => {
        const sample = await _readStartupSample();
        visibility = sample.visibility;
        return Boolean(sample.frames?.length);
      },
      { timeout, interval: 100, timeoutMsg: MISSING_FIRST_FRAME },
    );
  } catch (error) {
    if (error instanceof Error && error.message === MISSING_FIRST_FRAME) {
      throw new Error(
        `${MISSING_FIRST_FRAME} (last document visibility: ${visibility})`,
        { cause: error },
      );
    }
    throw error;
  }
}

/**
 * Waits for the signed-out action and verifies the first content renders
 * within two seconds. Returns the serialized original WebView render trace.
 */
async function _waitForDesktopStart(): Promise<string> {
  const timeout = getSessionWaitforTimeoutMs();
  await _waitForFirstFrame(timeout);
  await recordSessionPhase({
    phase: "connect",
    patch: {
      observedTextBefore: JSON.stringify((await _readStartupSample()).frames),
    },
  });
  const { continueInBrowser } = BROWSER_LOGIN_SELECTORS;
  await $(continueInBrowser).waitForDisplayed({ timeout });
  assert.equal(await readVisibleText(continueInBrowser), CONTINUE_LABEL);
  const { frames: trace, visibility } = await _readStartupSample();
  const visibilityDetail = `last document visibility: ${visibility}`;
  assert.ok(trace?.length, `${MISSING_FIRST_FRAME} (${visibilityDetail})`);
  const first = trace[0];
  assert.ok(
    first && first.elapsedMs >= 0 && first.elapsedMs < 2000,
    `First visible desktop content exceeded two seconds (${visibilityDetail}): ${JSON.stringify(trace)}`,
  );
  assert.ok(
    trace.some((frame) => {
      return frame.state === "signedOut" || frame.state === "failedPart";
    }),
    "The original WebView must reach the signed-out action without a retry",
  );
  return JSON.stringify(trace);
}

/**
 * Starts a browser sign-in, checks that the window waits for the browser, and
 * cancels it again. Returns the text that the window showed while it waited.
 */
async function _verifySignedOutAction(): Promise<string> {
  const timeout = getSessionWaitforTimeoutMs();
  const { continueInBrowser, cancel } = BROWSER_LOGIN_SELECTORS;
  await $(continueInBrowser).waitForClickable({ timeout });
  assert.equal(await readVisibleText(continueInBrowser), CONTINUE_LABEL);
  await assertNoAlert();

  await $(continueInBrowser).click();
  await $(cancel).waitForClickable({ timeout });
  const waitingText = await readVisibleText('[role="group"] [role="status"]');
  assert.ok(
    waitingText.startsWith(WAITING_TITLE),
    `Expected the window to wait for the browser: ${waitingText}`,
  );
  await assertNoAlert();

  await $(cancel).click();
  await $(continueInBrowser).waitForClickable({ timeout });
  assert.equal(
    await $(cancel).isExisting(),
    false,
    "Nothing is left to cancel after a cancel",
  );
  await assertNoAlert();
  return waitingText;
}

/**
 * Startup checks for packaged specs, such as launch and interactive
 * inspection.
 */
export const DesktopStartupChecks = {
  /**
   * Waits for the signed-out action and verifies the first content renders
   * within two seconds. Returns the serialized original WebView render trace.
   */
  waitForDesktopStart: _waitForDesktopStart,
  /**
   * Starts a browser sign-in, checks that the window waits for the browser, and
   * cancels it again. Returns the text that the window showed while it waited.
   */
  verifySignedOutAction: _verifySignedOutAction,
};
