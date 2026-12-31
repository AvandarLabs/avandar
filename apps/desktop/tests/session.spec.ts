/*
 * Signs in, quits, reopens without a network, reconnects and signs out in one
 * run folder.
 *
 * The API address of the build is a relay that this spec opens and closes, so
 * closing it takes the network away from the app alone. The sign-in goes over
 * the web pages. `docs/rules/desktop-testing.md` names the services, variables
 * and flags that the run needs.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { browser } from "@wdio/globals";
import { signIn } from "../scripts/driver/signInHelpers/signInHelpers";
import {
  CREDENTIAL_FILE,
  assertSignInServices,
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
  DesktopStartupChecks,
  assertAppLogIsPrivate,
  captureSessionScreenshot,
  readVisibleText,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";
import type { Relay } from "./driverSessionHelpers/driverAppHelpers";

const SEED_EMAIL = process.env.AVANDAR_DRIVER_SEED_EMAIL ?? "";
const SEED_PASSWORD = process.env.AVANDAR_DRIVER_SEED_PASSWORD ?? "";

describe("packaged native session", () => {
  let relay: Relay | undefined;

  before(async () => {
    await assertSignInServices();
    relay = await openRelay();
  });

  after(async () => {
    await relay?.close();
    stopAppAfterSession();
  });

  it("keeps the person through a quit and a lost network until they sign out", async () => {
    const startup = await DesktopStartupChecks.waitForDesktopStart();
    assert.ok(!existsSync(CREDENTIAL_FILE), "A run must start signed out");
    await recordSessionPhase({
      phase: "ready",
      patch: { observedTextBefore: startup },
    });

    await signIn(browser);
    const person = await waitForPerson();
    await captureSessionScreenshot("session-online.png");
    await recordSessionPhase({ phase: "interact" });

    await quitApp();
    assert.ok(existsSync(CREDENTIAL_FILE), "The sign-in must survive a quit");
    const kept = await readStoredSession();
    await relay?.close();
    relay = undefined;
    await reopenApp();
    assert.equal(await waitForPerson(), person);
    assert.equal(await waitForShownState("offlineKnown"), "offlineKnown");
    await captureSessionScreenshot("session-offline.png");

    relay = await openRelay();
    await waitForRenewal(kept.identity.lastCheck);
    assert.equal(await waitForPerson(), person);
    const renewed = await readStoredSession();

    await signOutInApp();
    assert.equal(await waitForShownState("signedOut"), "signedOut");
    const name = person.replace("Signed in as ", "");
    assert.ok(!(await readVisibleText("body")).includes(name));
    const logs = await readAppLogs();
    // The run started one app and this spec the other one.
    assert.equal(logs.length, 2);
    logs.forEach((log) => {
      assertAppLogIsPrivate({
        log,
        privateTexts: {
          "the name of the person": name,
          "the email address of the person": SEED_EMAIL,
          "the password of the person": SEED_PASSWORD,
          "the refresh token of the sign-in": kept.refreshToken,
          "the renewed refresh token": renewed.refreshToken,
        },
      });
    });
    const screenshot = await captureSessionScreenshot("session-signed-out.png");
    assert.ok(screenshot.screenshotBytes > 0);
    await recordSessionPhase({
      phase: "complete",
      patch: {
        status: "passed",
        activeState: "signedOut",
        observedText: "online, quit, offline, online, signed out",
      },
    });
  });
});
