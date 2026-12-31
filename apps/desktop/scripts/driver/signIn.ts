/*
 * Signs in to the packaged app the way a person does: over the web pages, in a
 * headless browser, and back to the app with the link of the last page.
 *
 * The name and the password of the seed user stay in the process of the spec.
 * The app gets only the link. A failure of a step says only which step it was,
 * because the driver saves its text as evidence.
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { BROWSER_LOGIN_SELECTORS } from "./browserLoginSelectors";
import { DRIVER_RUN_ENV } from "./driverEvidenceHelpers";
import type { Page } from "@playwright/test";

/** The part of the WebdriverIO browser that a sign-in needs in the window. */
export type DriverWindow = {
  $: (selector: string) => { click: () => Promise<void> };
};

/** How the system starts a closed app with a link. */
export type ColdStart = {
  /** The system gives the app none of the variables of this process. */
  env: Readonly<Record<string, string>>;
  stdoutFile: string;
  stderrFile: string;
};

const execFileAsync = promisify(execFile);

/** An address that no local person has, so that no mail is sent. */
const NOBODY_EMAIL = "driver-captcha-check@example.invalid";

const STEP_TIMEOUT_MS = 30000;
const POLL_INTERVAL_MS = 100;

/** The link in a mail of the local sign-in server. */
const MAIL_LINK_PATTERN = /https?:\/\/[^\s"<>()]+\/auth\/v1\/verify\?[^\s"<>()]+/;

function _readRequiredEnv(name: string): string {
  const value = process.env[name] ?? "";
  assert.ok(value.length > 0, `Set ${name} for this driver run`);
  return value;
}

/**
 * Runs a step in the browser and fails with `failure` alone. The original error
 * repeats typed texts and whole addresses.
 */
async function _runWebStep<T>(
  options: Readonly<{ failure: string; run: () => Promise<T> }>,
): Promise<T> {
  try {
    return await options.run();
  } catch {
    throw new Error(options.failure);
  }
}

async function _pollUntilDefined<T>(options: {
  read: () => Promise<T | undefined>;
  failure: string;
}): Promise<T> {
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  for (;;) {
    const value = await options.read();
    if (value !== undefined) {
      return value;
    }
    assert.ok(Date.now() < deadline, options.failure);
    await wait(POLL_INTERVAL_MS);
  }
}

/**
 * Asks the sign-in server for something that a captcha protects, without a
 * solved one, and returns whether the server refuses it for that reason.
 */
export async function isCaptchaRequired(): Promise<boolean> {
  const { href } = new URL(
    "/auth/v1/recover",
    _readRequiredEnv("AVANDAR_DRIVER_UPSTREAM_URL"),
  );
  const response = await fetch(href, {
    method: "POST",
    headers: {
      apikey: _readRequiredEnv("VITE_SUPABASE_ANON_KEY"),
      "content-type": "application/json",
    },
    body: JSON.stringify({ email: NOBODY_EMAIL }),
  });
  if (response.ok) {
    return false;
  }
  const answer = (await response.json().catch(() => {
    return {};
  })) as { error_code?: string };
  assert.equal(
    answer.error_code,
    "captcha_failed",
    `The sign-in server did not say whether it requires a captcha: ${response.status}`,
  );
  return true;
}

/**
 * Returns the file to which a driver build writes the address of the sign-in
 * page when it would open the browser.
 */
export function getOpenedAddressFile(): string {
  return join(_readRequiredEnv(DRIVER_RUN_ENV.userDir), "opened-address");
}

/**
 * Selects "Continue in your browser" in the window and returns the address of
 * the sign-in page. A driver build writes it to the run folder and opens
 * nothing.
 */
async function _startSignIn(driver: Readonly<DriverWindow>): Promise<string> {
  const addressFile = getOpenedAddressFile();
  await rm(addressFile, { force: true });
  await driver.$(BROWSER_LOGIN_SELECTORS.continueInBrowser).click();
  return _pollUntilDefined({
    read: async () => {
      return readFile(addressFile, "utf8").catch(() => {
        return undefined;
      });
    },
    failure: "The app did not open the sign-in page",
  });
}

/**
 * Opens an empty page in a headless browser of its own. No system link leads
 * from there to the app, like in a browser that blocks the first launch.
 */
export async function openSignInPage(): Promise<Page> {
  const webBrowser = await chromium.launch({ headless: true });
  const page = await webBrowser.newPage();
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  return page;
}

/** Closes the browser of a page from `openSignInPage`. */
export async function closeSignInPage(page: Page): Promise<void> {
  await page.context().browser()?.close();
}

/** Starts a sign-in in the window and opens its page in the browser. */
export async function openSignInFromApp(
  options: Readonly<{ driver: Readonly<DriverWindow>; page: Page }>,
): Promise<void> {
  const { driver, page } = options;
  const address = await _startSignIn(driver);
  await _runWebStep({
    failure: "The browser did not open the sign-in page",
    run: () => {
      return page.goto(address);
    },
  });
}

/** Signs in as the seed user on the web page that asks for it. */
export async function signInAsSeedUser(page: Page): Promise<void> {
  const email = _readRequiredEnv("AVANDAR_DRIVER_SEED_EMAIL");
  const password = _readRequiredEnv("AVANDAR_DRIVER_SEED_PASSWORD");
  await _runWebStep({
    failure: "The web page did not sign the seed user in",
    run: async () => {
      await page.locator('input[name="email"]').fill(email);
      await page.locator('input[name="password"]').fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
    },
  });
}

/**
 * Selects "Continue" on the web page and returns the link behind
 * "Open Avandar". The link holds a one-time code, so print it nowhere.
 */
export async function continueToApp(page: Page): Promise<string> {
  const link = await _runWebStep({
    failure: "The web page did not continue to the app",
    run: async () => {
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      return page
        .getByRole("link", { name: "Open Avandar" })
        .getAttribute("href");
    },
  });
  assert.ok(link, "The page must offer a link to the app");
  return link;
}

/** Signs this browser out on the web page. */
export async function signOutOnWeb(page: Page): Promise<void> {
  // The page asks the server for nothing before the person continues, so it
  // also names the account for a request that does not exist.
  const { href } = new URL(
    "/desktop-authorize?authorization_id=sign-out",
    _readRequiredEnv("VITE_APP_URL"),
  );
  await _runWebStep({
    failure: "The web page did not sign the browser out",
    run: async () => {
      await page.goto(href);
      await page.getByRole("button", { name: "Use another account" }).click();
      await page.waitForURL((address) => {
        return address.pathname === "/signin";
      });
    },
  });
}

async function _fetchFromMailbox(path: string): Promise<unknown> {
  const response = await fetch(
    new URL(path, _readRequiredEnv("AVANDAR_DRIVER_MAILBOX_URL")),
  );
  assert.ok(response.ok, `The local mailbox answered ${response.status}`);
  return response.json();
}

async function _readNewestMailId(email: string): Promise<string | undefined> {
  const query = encodeURIComponent(`to:"${email}"`);
  const { messages } = (await _fetchFromMailbox(
    `/api/v1/search?limit=1&query=${query}`,
  )) as { messages: Array<{ ID: string }> };
  return messages[0]?.ID;
}

async function _submitNewPassword(options: {
  page: Page;
  password: string;
}): Promise<void> {
  const { page, password } = options;
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirmPassword"]').fill(password);
  await page.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL((address) => {
    return address.pathname !== "/update-password";
  });
}

/**
 * Gives the seed user a new password from the sign-in page, over the mail in
 * the local mailbox. The browser is signed in afterwards.
 */
export async function resetPasswordOnWeb(options: {
  page: Page;
  newPassword: string;
}): Promise<void> {
  const { page, newPassword } = options;
  const email = _readRequiredEnv("AVANDAR_DRIVER_SEED_EMAIL");
  const earlierMailId = await _readNewestMailId(email);
  await _runWebStep({
    failure: "The web page did not send the reset mail",
    run: async () => {
      await page.getByRole("link", { name: "Forgot your password?" }).click();
      // The page before it has a field of the same name, so wait for the button.
      const resetButton = page.getByRole("button", { name: "Reset password" });
      await resetButton.waitFor();
      await page.locator('input[name="email"]').fill(email);
      await resetButton.click();
    },
  });
  const mailId = await _pollUntilDefined({
    read: async () => {
      const newestMailId = await _readNewestMailId(email);
      return newestMailId === earlierMailId ? undefined : newestMailId;
    },
    failure: "The reset mail did not arrive in the local mailbox",
  });
  const { Text: text } = (await _fetchFromMailbox(
    `/api/v1/message/${mailId}`,
  )) as { Text: string };
  const resetLink = MAIL_LINK_PATTERN.exec(text)?.[0];
  assert.ok(resetLink, "The reset mail must hold a link");
  await _runWebStep({
    failure: "The web page did not take the new password",
    run: async () => {
      await page.goto(resetLink);
      await _submitNewPassword({ page, password: newPassword });
    },
  });
}

/** Gives the seed user the original password again, in a signed-in browser. */
export async function restoreSeedPassword(page: Page): Promise<void> {
  const { href } = new URL(
    "/update-password",
    _readRequiredEnv("VITE_APP_URL"),
  );
  const password = _readRequiredEnv("AVANDAR_DRIVER_SEED_PASSWORD");
  await _runWebStep({
    failure:
      "The web page did not restore the password of the seed user. Restore it by hand if signing in with it fails",
    run: async () => {
      await page.goto(href);
      await _submitNewPassword({ page, password });
    },
  });
}

/**
 * Lets the system hand a link to the driver build, as a browser does after the
 * person allows it. A closed app needs `coldStart`.
 */
export async function deliverLink(
  options: Readonly<{ link: string; coldStart?: Readonly<ColdStart> }>,
): Promise<void> {
  const { link, coldStart } = options;
  // <bundle>.app/Contents/MacOS/<executable>
  const bundlePath = resolve(
    _readRequiredEnv(DRIVER_RUN_ENV.binaryPath),
    "../../..",
  );
  const startArgs = coldStart
    ? [
        "--stdout",
        coldStart.stdoutFile,
        "--stderr",
        coldStart.stderrFile,
        ...Object.entries(coldStart.env).flatMap(([name, value]) => {
          return ["--env", `${name}=${value}`];
        }),
      ]
    : [];
  try {
    await execFileAsync("open", ["-a", bundlePath, ...startArgs, link]);
  } catch {
    // The original error repeats the whole command, with the code in the link.
    throw new Error("The system did not hand the link to the app");
  }
}

/**
 * Signs in to the running app as the seed user, in a browser that nobody has
 * signed in to yet. The window shows the person a moment later.
 *
 * Specs that need a signed-in app call it. The build must use the local stack
 * and a running web app: see `docs/rules/desktop-testing.md`.
 */
export async function signIn(driver: Readonly<DriverWindow>): Promise<void> {
  const page = await openSignInPage();
  try {
    await openSignInFromApp({ driver, page });
    await signInAsSeedUser(page);
    await deliverLink({ link: await continueToApp(page) });
  } finally {
    await closeSignInPage(page);
  }
}
