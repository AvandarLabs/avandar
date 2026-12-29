/*
 * Shared WebdriverIO interaction, phase-recording, and screenshot helpers
 * reused across desktop launch and inspect specs.
 */

import { $, $$, browser } from "@wdio/globals";
import {
  DEFAULT_SCREENSHOT_FILENAME,
  DRIVER_RUN_ENV,
  sanitizeDriverText,
  updateEvidenceReport,
} from "../scripts/driver/driverEvidenceHelpers";
import { decodeAndSavePngScreenshot } from "../scripts/driver/driverScreenshotHelpers";
import type {
  DriverRunEvidence,
  DriverRunPhase,
  SavedScreenshotResult,
} from "../scripts/driver/driverEvidenceHelpers";

/** Disposable non-credential email typed into anonymous sign-in inputs. */
export const DISPOSABLE_CHECK_EMAIL = "driver-check@example.invalid";

/** Disposable non-credential email used by default during inspect runs. */
export const DISPOSABLE_INSPECT_EMAIL = "driver-inspect@example.invalid";

/** Test ID selector for the signed-out desktop continue button. */
export const CONTINUE_BROWSER_TESTID =
  '[data-testid="desktop-continue-browser"]';

/** Test ID selector for the browser handoff cancel button. */
export const HANDOFF_CANCEL_TESTID = '[data-testid="desktop-handoff-cancel"]';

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

async function _findFirstMatchingElement(
  options: Readonly<{
    elements: WebdriverIO.ElementArray;
    index: number;
    predicate: (element: WebdriverIO.Element) => Promise<boolean>;
  }>,
): Promise<WebdriverIO.Element | undefined> {
  const current = options.elements[options.index];
  if (current === undefined) {
    return undefined;
  }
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

/** Returns an element only when it exists in the DOM and is displayed. */
export async function findDisplayedElementBySelector(
  selector: string,
): Promise<WebdriverIO.Element | undefined> {
  try {
    const element = await $(selector).getElement();
    if (!(await element.isExisting())) {
      return undefined;
    }
    if (!(await element.isDisplayed())) {
      return undefined;
    }
    return element;
  } catch {
    return undefined;
  }
}

/** Reads concatenated visible text from all displayed alert/status regions. */
export async function readDisplayedAlertOrStatusText(): Promise<string> {
  const regions = await $$('[role="alert"], [role="status"]').getElements();
  const texts = await regions.map(async (region) => {
    try {
      if (!(await region.isDisplayed())) {
        return "";
      }
      return (await region.getText()).replace(/\s+/g, " ").trim();
    } catch {
      return "";
    }
  });
  return texts
    .filter((entry) => {
      return entry.length > 0;
    })
    .join(" | ");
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
  if (
    (await findDisplayedElementBySelector(HANDOFF_CANCEL_TESTID)) !== undefined
  ) {
    return { kind: "desktop-browser-handoff", buttonText: CANCEL_TEXT };
  }
  if (
    (await findDisplayedElementBySelector(CONTINUE_BROWSER_TESTID)) !==
    undefined
  ) {
    return {
      kind: "desktop-signed-out",
      buttonText: CONTINUE_IN_BROWSER_TEXT,
    };
  }
  if ((await findVisibleButtonByText(CONTINUE_IN_BROWSER_TEXT)) !== undefined) {
    return {
      kind: "desktop-signed-out",
      buttonText: CONTINUE_IN_BROWSER_TEXT,
    };
  }
  if (
    (await findDisplayedElementBySelector(EMAIL_INPUT_SELECTOR)) !== undefined
  ) {
    return { kind: "web-signin", selector: EMAIL_INPUT_SELECTOR };
  }
  if ((await findVisibleButtonByText(CANCEL_TEXT)) !== undefined) {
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
