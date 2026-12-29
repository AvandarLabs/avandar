/*
 * Shared WebdriverIO interaction, phase-recording, and screenshot helpers
 * reused across desktop launch and inspect specs.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { $, $$, browser } from "@wdio/globals";
import {
  DEFAULT_SCREENSHOT_FILENAME,
  DRIVER_RUN_ENV,
  sanitizeDriverText,
  updateEvidenceReport,
} from "../scripts/driver/driverEvidenceHelpers";
import type {
  DriverRunEvidence,
  DriverRunPhase,
} from "../scripts/driver/driverEvidenceHelpers";

/** Disposable non-credential email typed into anonymous sign-in inputs. */
export const DISPOSABLE_CHECK_EMAIL = "driver-check@example.invalid";

/** Disposable non-credential email used by default during inspect runs. */
export const DISPOSABLE_INSPECT_EMAIL = "driver-inspect@example.invalid";

/** Interactive target detected on an anonymous desktop window. */
export type ReachableLaunchState =
  | { kind: "web-signin"; selector: string }
  | { kind: "desktop-signed-out"; buttonText: string }
  | { kind: "desktop-browser-handoff"; buttonText: string };

/** Resolved interactive parameters passed to `inspect.spec.ts`. */
export type SessionInspectConfig = {
  readSelector: string;
  clickSelector: string | undefined;
  typeSelector: string | undefined;
  typeText: string | undefined;
  screenshotName: string;
};

const DEFAULT_WAITFOR_TIMEOUT_MS = 15000;
const EMAIL_INPUT_SELECTOR = 'input[name="email"]';
const CONTINUE_IN_BROWSER_TEXT = "continue in your browser";
const CANCEL_TEXT = "cancel";

function _getEvidenceDir(): string {
  return process.env[DRIVER_RUN_ENV.evidenceDir] ?? "";
}

function _normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

async function _isSelectorDisplayed(selector: string): Promise<boolean> {
  try {
    const element = await $(selector);
    if (!(await element.isExisting())) {
      return false;
    }
    return await element.isDisplayed();
  } catch {
    return false;
  }
}

async function _findFirstMatchingElement(
  options: Readonly<{
    elements: readonly WebdriverIO.Element[];
    index: number;
    predicate: (element: WebdriverIO.Element) => Promise<boolean>;
  }>,
): Promise<WebdriverIO.Element | undefined> {
  if (options.index >= options.elements.length) {
    return undefined;
  }
  const current = options.elements[options.index];
  if (await options.predicate(current)) {
    return current;
  }
  return _findFirstMatchingElement({
    elements: options.elements,
    index: options.index + 1,
    predicate: options.predicate,
  });
}

/** Returns the bounded interaction timeout configured for this driver run. */
export function getSessionWaitforTimeoutMs(): number {
  const parsed = Number(process.env[DRIVER_RUN_ENV.waitforTimeoutMs]);
  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed;
  }
  return DEFAULT_WAITFOR_TIMEOUT_MS;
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

/** Captures a PNG screenshot into the evidence dir and updates evidence. */
export async function captureSessionScreenshot(
  filename: string = DEFAULT_SCREENSHOT_FILENAME,
): Promise<{
  screenshotFile?: string;
  screenshotBytes: number;
  screenshotReason?: string;
}> {
  const evidenceDir = _getEvidenceDir();
  const safeName = basename(filename).endsWith(".png")
    ? basename(filename)
    : `${basename(filename)}.png`;
  try {
    const base64Png = await browser.takeScreenshot();
    const pngBytes = Buffer.from(base64Png, "base64");
    if (pngBytes.length === 0) {
      throw new Error("WebDriver returned empty screenshot bytes");
    }
    if (evidenceDir.length > 0) {
      await mkdir(evidenceDir, { recursive: true });
      await writeFile(join(evidenceDir, safeName), pngBytes);
      await updateEvidenceReport({
        evidenceDir,
        patch: {
          screenshotFile: safeName,
          screenshotBytes: pngBytes.length,
          screenshotReason: undefined,
        },
      });
    }
    return { screenshotFile: safeName, screenshotBytes: pngBytes.length };
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    const reason = sanitizeDriverText(`Failed to capture screenshot: ${detail}`);
    if (evidenceDir.length > 0) {
      await updateEvidenceReport({
        evidenceDir,
        patch: { screenshotBytes: 0, screenshotReason: reason },
      });
    }
    return { screenshotBytes: 0, screenshotReason: reason };
  }
}

/** Reads and trims visible text from the target CSS selector. */
export async function readVisibleText(selector: string): Promise<string> {
  const element = await $(selector);
  await element.waitForExist({ timeout: getSessionWaitforTimeoutMs() });
  const text = await element.getText();
  return text.replace(/\s+/g, " ").trim();
}

/** Finds the first visible `<button>` whose label contains `textFragment`. */
export async function findVisibleButtonByText(
  textFragment: string,
): Promise<WebdriverIO.Element | undefined> {
  const normalizedTarget = _normalizeText(textFragment);
  const buttons = await $$("button").getElements();
  return _findFirstMatchingElement({
    elements: buttons,
    index: 0,
    predicate: async (button) => {
      try {
        if (!(await button.isDisplayed())) {
          return false;
        }
        const label = _normalizeText(await button.getText());
        return label.includes(normalizedTarget);
      } catch {
        return false;
      }
    },
  });
}

/** Returns true when the given selector matches `document.activeElement`. */
export async function isSelectorFocused(selector: string): Promise<boolean> {
  return browser.execute((cssSelector: string) => {
    const node = document.querySelector(cssSelector);
    return node !== null && document.activeElement === node;
  }, selector);
}

/** Detects which anonymous start state is currently visible in the window. */
export async function detectReachableLaunchState(): Promise<
  ReachableLaunchState | undefined
> {
  const hasHandoffCancel = await _isSelectorDisplayed(
    '[data-testid="desktop-handoff-cancel"]',
  );
  if (hasHandoffCancel) {
    return { kind: "desktop-browser-handoff", buttonText: CANCEL_TEXT };
  }
  const hasContinueTestId = await _isSelectorDisplayed(
    '[data-testid="desktop-continue-browser"]',
  );
  if (hasContinueTestId) {
    return {
      kind: "desktop-signed-out",
      buttonText: CONTINUE_IN_BROWSER_TEXT,
    };
  }
  const continueButton = await findVisibleButtonByText(CONTINUE_IN_BROWSER_TEXT);
  if (continueButton !== undefined) {
    return {
      kind: "desktop-signed-out",
      buttonText: CONTINUE_IN_BROWSER_TEXT,
    };
  }
  if (await _isSelectorDisplayed(EMAIL_INPUT_SELECTOR)) {
    return { kind: "web-signin", selector: EMAIL_INPUT_SELECTOR };
  }
  const cancelButton = await findVisibleButtonByText(CANCEL_TEXT);
  if (cancelButton !== undefined) {
    const bodyText = _normalizeText(await readVisibleText("body"));
    if (bodyText.includes("browser") || bodyText.includes("sign in")) {
      return { kind: "desktop-browser-handoff", buttonText: CANCEL_TEXT };
    }
  }
  return undefined;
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
