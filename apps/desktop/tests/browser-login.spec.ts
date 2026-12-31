/*
 * Signs in to the packaged app through the web pages, with the app open and
 * closed, and checks what ends a sign-in and what does not. The tests run in
 * this order in one run folder, and each one goes on from the state of the one
 * before it.
 *
 * A headless browser never opens the app by itself, like a browser that blocks
 * the first launch. The spec takes the link from the page's "Open Avandar" and
 * hands it to the system.
 *
 * It needs the services and variables of `session.spec.ts`, and also
 * AVANDAR_DRIVER_MAILBOX_URL, the mailbox of the local stack. The seed user has
 * another password during the last test. When the stack asks for a captcha, the
 * pages solve it on the way.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { $, browser } from "@wdio/globals";
import { BROWSER_LOGIN_SELECTORS } from "../scripts/driver/browserLoginSelectors";
import { isRelayUpstreamUrl } from "../scripts/driver/makeDriverServiceEnv";
import {
  closeSignInPage,
  continueToApp,
  deliverLink,
  openSignInPage,
  resetPasswordOnWeb,
  restoreSeedPassword,
  signInAsSeedUser,
  signOutOnWeb,
  startSignIn,
} from "../scripts/driver/signIn";
import {
  ATTEMPT_FILE,
  CREDENTIAL_FILE,
  assertOneAppWindow,
  assertSignInServices,
  getAppPid,
  minimizeWindow,
  openAppWithLink,
  openRelay,
  quitApp,
  readAppLogs,
  readStoredSession,
  reopenApp,
  signOutInApp,
  stopAppAfterSession,
  waitForPerson,
  waitForRenewal,
  waitForRestoredWindow,
  waitForShownState,
  waitUntil,
} from "./driverSessionHelpers/driverAppHelpers";
import {
  assertAppLogIsPrivate,
  captureSessionScreenshot,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";
import type { Relay, ShownState } from "./driverSessionHelpers/driverAppHelpers";
import type { Page } from "@playwright/test";

const SEED_EMAIL = process.env.AVANDAR_DRIVER_SEED_EMAIL ?? "";
const SEED_PASSWORD = process.env.AVANDAR_DRIVER_SEED_PASSWORD ?? "";
const RESET_PASSWORD = `${SEED_PASSWORD}-after-reset`;

/** How long a refused link gets to do harm. */
const SETTLE_MS = 2000;

/** Starts a sign-in in the window and opens its page in the browser. */
async function _openSignInFromApp(page: Page): Promise<void> {
  await page.goto(await startSignIn(browser));
}

/** Hands the link of the page's button to the app that is open. */
async function _openAgain(link: string): Promise<ShownState> {
  await deliverLink({ link });
  return waitForShownState("online");
}

/** Quits the app, takes its connection away and starts it again. */
async function _restartDisconnected(relay: Relay): Promise<ShownState> {
  await quitApp();
  await relay.close();
  await reopenApp();
  return waitForShownState("offlineKnown");
}

describe("packaged browser sign-in", () => {
  const links: string[] = [];
  let page: Page;
  let relay: Relay | undefined;
  let hasResetPassword = false;

  /** Continues on the web page and remembers the link for the log check. */
  const continueOnWeb = async (): Promise<string> => {
    const link = await continueToApp(page);
    links.push(link);
    return link;
  };

  before(async () => {
    await assertSignInServices();
    assert.ok(
      isRelayUpstreamUrl(process.env.AVANDAR_DRIVER_MAILBOX_URL ?? ""),
      "AVANDAR_DRIVER_MAILBOX_URL must be the mailbox of the local stack, with a port",
    );
    relay = await openRelay();
    page = await openSignInPage();
  });

  after(async () => {
    if (hasResetPassword) {
      await restoreSeedPassword(page);
    }
    await closeSignInPage(page);
    await relay?.close();
    stopAppAfterSession();
  });

  it("A blocked first launch offers a working button", async () => {
    assert.equal(await waitForShownState("signedOut"), "signedOut");
    assert.ok(!existsSync(CREDENTIAL_FILE), "A run must start signed out");
    await recordSessionPhase({ phase: "ready" });
    const pid = await getAppPid();
    await _openSignInFromApp(page);
    await recordSessionPhase({ phase: "interact" });
    await signInAsSeedUser(page);
    const link = await continueOnWeb();
    assert.equal(await waitForShownState("waiting"), "waiting");
    await captureSessionScreenshot("browser-login-waiting.png");
    await minimizeWindow();
    assert.equal(await _openAgain(link), "online");
    await waitForRestoredWindow();
    assert.equal(await getAppPid(), pid, "The open app must take the link");
    await assertOneAppWindow();
    await captureSessionScreenshot("browser-login-online.png");
  });

  it("leaves the browser signed in after a sign-out in the app, and takes no used link", async () => {
    const usedLink = links[0];
    assert.ok(usedLink, "The first test must have signed in");
    await signOutInApp();
    await _openSignInFromApp(page);
    await deliverLink({ link: usedLink });
    // The browser offers to continue without asking who the person is.
    const link = await continueOnWeb();
    // A used link that counted would have ended the sign-in that is open now.
    assert.equal(await waitForShownState("waiting"), "waiting");
    assert.equal(await _openAgain(link), "online");
  });

  it("stays signed in after a sign-out in the browser, also after a restart", async () => {
    const { identity } = await readStoredSession();
    await signOutOnWeb(page);
    await quitApp();
    await reopenApp();
    await waitForRenewal(identity.lastCheck);
    assert.equal(await waitForShownState("online"), "online");
  });

  it("signs nobody in after a cancel", async () => {
    await signOutInApp();
    await _openSignInFromApp(page);
    await signInAsSeedUser(page);
    const link = await continueOnWeb();
    await $(BROWSER_LOGIN_SELECTORS.cancel).click();
    assert.equal(await waitForShownState("signedOut"), "signedOut");
    assert.equal(await $(BROWSER_LOGIN_SELECTORS.cancel).isExisting(), false);
    await waitUntil({
      isDone: () => {
        return !existsSync(ATTEMPT_FILE);
      },
      failure: "Cancel must remove the sign-in from this computer",
    });
    await deliverLink({ link });
    await wait(SETTLE_MS);
    assert.equal(await waitForShownState("signedOut"), "signedOut");
    assert.ok(!existsSync(CREDENTIAL_FILE), "Nobody may be signed in");
  });

  it("opens the closed app with the link and signs in", async () => {
    await _openSignInFromApp(page);
    const link = await continueOnWeb();
    await quitApp();
    assert.ok(existsSync(ATTEMPT_FILE), "The sign-in must survive a quit");
    await openAppWithLink(link);
    assert.equal(await waitForShownState("online"), "online");
    await assertOneAppWindow();
    await captureSessionScreenshot("browser-login-cold-start.png");
  });

  it("After captcha and reset the app reopens offline", async () => {
    await signOutInApp();
    await signOutOnWeb(page);
    await _openSignInFromApp(page);
    await resetPasswordOnWeb({ page, newPassword: RESET_PASSWORD });
    hasResetPassword = true;
    assert.equal(await _openAgain(await continueOnWeb()), "online");
    assert.ok(relay, "The app must have had a connection until now");
    assert.equal(await _restartDisconnected(relay), "offlineKnown");
    await captureSessionScreenshot("browser-login-offline.png");
  });

  it("prints no link, password, token or name", async () => {
    const name = (await waitForPerson()).replace("Signed in as ", "");
    const { refreshToken } = await readStoredSession();
    const privateLinkTexts = links.flatMap((link, index) => {
      return [...new URL(link).searchParams].map(([field, value]) => {
        return [`the ${field} of link ${index + 1}`, value];
      });
    });
    const logs = await readAppLogs();
    // The run started one app, this spec started three more.
    assert.equal(logs.length, 4);
    logs.forEach((log) => {
      assertAppLogIsPrivate({
        log,
        privateTexts: {
          ...Object.fromEntries(privateLinkTexts),
          "the name of the person": name,
          "the email address of the person": SEED_EMAIL,
          "the password of the person": SEED_PASSWORD,
          "the refresh token of the sign-in": refreshToken,
        },
      });
    });
    await recordSessionPhase({
      phase: "complete",
      patch: {
        status: "passed",
        activeState: "offlineKnown",
        observedText: "online, used link, cancel, closed app, reset, offline",
      },
    });
  });
});
