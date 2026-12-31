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
 * another password during the last test. When the stack requires a captcha, the
 * pages solve it on the way. With AVANDAR_DRIVER_EXPECT_CAPTCHA the run fails
 * on a stack that requires none.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { $, browser } from "@wdio/globals";
import { waitUntil } from "../scripts/driver/pollHelpers";
import { BROWSER_LOGIN_SELECTORS } from "../scripts/driver/browserLoginSelectors.constants";
import { isRelayUpstreamUrl } from "../scripts/driver/makeDriverServiceEnv";
import {
  closeSignInPage,
  continueToApp,
  deliverLink,
  getOpenedAddressFile,
  isCaptchaRequired,
  openSignInFromApp,
  openSignInPage,
  resetPasswordOnWeb,
  restoreSeedPassword,
  signInAsSeedUser,
  signOutOnWeb,
} from "../scripts/driver/signInHelpers/signInHelpers";
import {
  ATTEMPT_FILE,
  CREDENTIAL_FILE,
  assertSignInServices,
  getAppPid,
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
  waitForShownState,
} from "./driverSessionHelpers/driverAppHelpers";
import {
  assertAppLogIsPrivate,
  captureSessionScreenshot,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";
import {
  assertOneAppWindow,
  assertWindowNotMinimized,
  minimizeWindow,
  waitForRestoredWindow,
} from "./driverSessionHelpers/driverWindowHelpers/driverWindowHelpers";
import type {
  Relay,
  ShownState,
} from "./driverSessionHelpers/driverAppHelpers";
import type { Page } from "@playwright/test";

const SEED_EMAIL = process.env.AVANDAR_DRIVER_SEED_EMAIL ?? "";
const SEED_PASSWORD = process.env.AVANDAR_DRIVER_SEED_PASSWORD ?? "";
const RESET_PASSWORD = `${SEED_PASSWORD}-after-reset`;

/** How long the app gets to do what it must not do. */
const SETTLE_MS = 2000;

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
  let openedPage: Page | undefined;
  let relay: Relay | undefined;
  let mayHaveResetPassword = false;

  /** Returns the page of the browser that runs for all tests. */
  const getPage = (): Page => {
    assert.ok(openedPage, "The browser for the web pages must have started");
    return openedPage;
  };

  /** Continues on the web page and remembers the link for the log check. */
  const continueOnWeb = async (): Promise<string> => {
    const link = await continueToApp(getPage());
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
    openedPage = await openSignInPage();
  });

  after(async () => {
    try {
      if (openedPage && mayHaveResetPassword) {
        await restoreSeedPassword(openedPage);
      }
    } finally {
      try {
        if (openedPage) {
          await closeSignInPage(openedPage);
        }
      } finally {
        try {
          await relay?.close();
        } finally {
          stopAppAfterSession();
        }
      }
    }
  });

  it("A blocked first launch offers a working button", async () => {
    assert.equal(await waitForShownState("signedOut"), "signedOut");
    assert.ok(!existsSync(CREDENTIAL_FILE), "A run must start signed out");
    await recordSessionPhase({ phase: "ready" });
    const pid = await getAppPid();
    await openSignInFromApp({ driver: browser, page: getPage() });
    await recordSessionPhase({ phase: "interact" });
    await signInAsSeedUser(getPage());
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

  it("keeps the sign-in when its link comes again", async () => {
    const usedLink = links[0];
    assert.ok(usedLink, "The first test must have signed in");
    const pid = await getAppPid();
    const storedSession = await readFile(CREDENTIAL_FILE, "utf8");
    await deliverLink({ link: usedLink });
    await wait(SETTLE_MS);
    assert.equal(await waitForShownState("online"), "online");
    assert.equal(await getAppPid(), pid, "The same app must still run");
    assert.ok(
      (await readFile(CREDENTIAL_FILE, "utf8")) === storedSession,
      "A used link must not change the stored session",
    );
  });

  it("leaves the browser signed in after a sign-out in the app, and takes no used link", async () => {
    const usedLink = links[0];
    assert.ok(usedLink, "The first test must have signed in");
    await signOutInApp();
    await openSignInFromApp({ driver: browser, page: getPage() });
    await deliverLink({ link: usedLink });
    // The browser offers to continue without asking who the person is.
    const link = await continueOnWeb();
    // A used link that counted would have ended the sign-in that is open now.
    assert.equal(await waitForShownState("waiting"), "waiting");
    assert.equal(await _openAgain(link), "online");
  });

  it("stays signed in after a sign-out in the browser, also after a restart", async () => {
    const { identity } = await readStoredSession();
    await signOutOnWeb(getPage());
    await quitApp();
    await reopenApp();
    await waitForRenewal(identity.lastCheck);
    assert.equal(await waitForShownState("online"), "online");
  });

  it("signs nobody in after a cancel", async () => {
    await signOutInApp();
    await openSignInFromApp({ driver: browser, page: getPage() });
    await signInAsSeedUser(getPage());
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
    await openSignInFromApp({ driver: browser, page: getPage() });
    const link = await continueOnWeb();
    await quitApp();
    assert.ok(existsSync(ATTEMPT_FILE), "The sign-in must survive a quit");
    await rm(getOpenedAddressFile());
    await reopenApp();
    assert.equal(await waitForShownState("waiting"), "waiting");
    await wait(SETTLE_MS);
    assert.ok(
      !existsSync(getOpenedAddressFile()),
      "A start with an open sign-in must not open the browser again",
    );
    await quitApp();
    await openAppWithLink(link);
    assert.equal(await waitForShownState("online"), "online");
    await assertWindowNotMinimized();
    await assertOneAppWindow();
    await captureSessionScreenshot("browser-login-cold-start.png");
  });

  it("After captcha and reset the app reopens offline", async () => {
    const hasCaptcha = await isCaptchaRequired();
    await recordSessionPhase({
      phase: "interact",
      patch: { isCaptchaRequired: hasCaptcha },
    });
    assert.ok(
      hasCaptcha || !process.env.AVANDAR_DRIVER_EXPECT_CAPTCHA,
      "This run expects a captcha, and the sign-in server requires none",
    );
    await signOutInApp();
    await signOutOnWeb(getPage());
    await openSignInFromApp({ driver: browser, page: getPage() });
    // A reset that fails half way can have changed the password too.
    mayHaveResetPassword = true;
    await resetPasswordOnWeb({
      page: getPage(),
      newPassword: RESET_PASSWORD,
    });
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
    // The run started one app, this spec started four more.
    assert.equal(logs.length, 5);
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
