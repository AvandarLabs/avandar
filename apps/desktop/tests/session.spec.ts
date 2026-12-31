/*
 * Signs in, quits, reopens without a network, reconnects and signs out in one
 * run folder.
 *
 * The API address of the build is a relay that this spec opens and closes, so
 * closing it takes the network away from the app alone. Before the run, set
 * AVANDAR_DRIVER_UPSTREAM_URL to the local Supabase stack behind the relay, and
 * AVANDAR_DRIVER_SEED_EMAIL and AVANDAR_DRIVER_SEED_PASSWORD to its seed user.
 * Pass --timeout-ms 240000, because the app can take long to reconnect.
 *
 * The build also needs --supabase-api-url (the relay), --supabase-anon-key,
 * --app-url and --oauth-client-id (a public client of the local stack that
 * returns to avandar-test://auth). The log check looks for the password, so
 * give the user one that no name or path of the app contains.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { $, $$, browser } from "@wdio/globals";
import { DRIVER_RUN_ENV } from "../scripts/driver/driverEvidenceHelpers";
import { makeIsolatedUserHomeEnv } from "../scripts/driver/driverIsolationHelpers";
import { getIncumbentPidFromExecutablePath } from "../scripts/driver/driverRunHelpers";
import { isRelayUpstreamUrl } from "../scripts/driver/makeDriverServiceEnv";
import {
  CONTINUE_SELECTOR,
  DesktopStartupChecks,
  assertAppLogIsPrivate,
  captureSessionScreenshot,
  readVisibleText,
  recordSessionPhase,
} from "./driverSessionHelpers/driverSessionHelpers";
import type { DeleteSessionOverwrite } from "./driverSessionHelpers/driverSessionHelpers";
import type { ChildProcess } from "node:child_process";
import type { Server, Socket } from "node:net";

const HOME_DIR = process.env[DRIVER_RUN_ENV.userDir] ?? "";
const BINARY_PATH = process.env[DRIVER_RUN_ENV.binaryPath] ?? "";
const DRIVER_PORT = process.env[DRIVER_RUN_ENV.port] ?? "";
const WDIO_LOG_DIR = process.env[DRIVER_RUN_ENV.wdioLogDir] ?? "";
const API_URL = process.env.VITE_SUPABASE_API_URL ?? "";
const UPSTREAM_URL = process.env.AVANDAR_DRIVER_UPSTREAM_URL ?? "";
const SEED_EMAIL = process.env.AVANDAR_DRIVER_SEED_EMAIL ?? "";
const SEED_PASSWORD = process.env.AVANDAR_DRIVER_SEED_PASSWORD ?? "";

const CREDENTIAL_FILE = join(HOME_DIR, "driver-session");
/** File to which WebdriverIO writes what the app that it started prints. */
const STARTED_APP_LOG = /^wdio-\d{4}-.*\.log$/;
const PERSON_SELECTOR = '[role="status"] p';
const SIGNED_IN = /^Signed in as \S/;
const OFFLINE_TEXT = "Avandar cannot reach its server right now.";
const STEP_TIMEOUT_MS = 30000;
/** Outlasts the longest pause between two renewals here, 32 seconds. */
const RENEWAL_TIMEOUT_MS = 75000;

type Relay = { close: () => Promise<void> };
type StoredSession = { refreshToken: string; identity: { lastCheck: number } };
type ReopenedApp = { child: ChildProcess; readOutput: () => string };

async function _waitUntil(options: {
  isDone: () => boolean | Promise<boolean>;
  failure: string;
  timeoutMs?: number;
}): Promise<void> {
  const { isDone, failure, timeoutMs = STEP_TIMEOUT_MS } = options;
  const deadline = Date.now() + timeoutMs;
  while (!(await isDone())) {
    assert.ok(Date.now() < deadline, failure);
    await wait(100);
  }
}

/** Forwards the API address of the build to the stack until it is closed. */
async function _openRelay(): Promise<Relay> {
  const upstream = new URL(UPSTREAM_URL);
  const sockets = new Set<Socket>();
  const server: Server = createServer((incoming) => {
    const outgoing = connect(Number(upstream.port), upstream.hostname);
    [incoming, outgoing].forEach((socket) => {
      sockets.add(socket);
      socket.on("error", () => {
        incoming.destroy();
        outgoing.destroy();
      });
      socket.on("close", () => {
        sockets.delete(socket);
      });
    });
    incoming.pipe(outgoing).pipe(incoming);
  });
  const { port, hostname } = new URL(API_URL);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(port), hostname, resolve);
  });
  return {
    close: () => {
      return new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        sockets.forEach((socket) => {
          socket.destroy();
        });
      });
    },
  };
}

function _isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function _signIn(): Promise<void> {
  const outcomeFile = join(HOME_DIR, "signed-in");
  await writeFile(join(HOME_DIR, "request-sign-in"), "");
  await _waitUntil({
    isDone: () => {
      return existsSync(outcomeFile);
    },
    failure: "The native fixture did not finish the sign-in",
  });
  assert.equal(await readFile(outcomeFile, "utf8"), "Online");
}

async function _waitForPerson(): Promise<string> {
  let shown = "";
  await _waitUntil({
    isDone: async () => {
      shown = (await $(PERSON_SELECTOR).isExisting())
        ? await readVisibleText(PERSON_SELECTOR)
        : "";
      return SIGNED_IN.test(shown);
    },
    failure: "The window did not show who is signed in",
  });
  return shown;
}

async function _isOfflineTextShown(): Promise<boolean> {
  const body = await readVisibleText("body");
  assert.ok(
    !body.includes("Continue in your browser"),
    "A known person must never see the sign-in screen",
  );
  return body.includes(OFFLINE_TEXT);
}

/**
 * Reads the stored session. The app replaces the file in one step, so a read
 * never sees half of it.
 */
async function _readStoredSession(): Promise<StoredSession> {
  const file = await readFile(CREDENTIAL_FILE, "utf8");
  // The entry follows a header line.
  return JSON.parse(file.slice(file.indexOf("\n") + 1)) as StoredSession;
}

/** Reads what each of the two app processes of this run has printed. */
async function _readAppLogs(app: ReopenedApp): Promise<readonly string[]> {
  const names = (await readdir(WDIO_LOG_DIR)).filter((name) => {
    return STARTED_APP_LOG.test(name);
  });
  const startedAppLogs = await Promise.all(
    names.map((name) => {
      return readFile(join(WDIO_LOG_DIR, name), "utf8");
    }),
  );
  return [startedAppLogs.join("\n"), app.readOutput()];
}

/**
 * Waits until the server has confirmed the session after `lastCheck`, and the
 * window has dropped the offline text.
 */
async function _waitForRenewal(lastCheck: number): Promise<void> {
  await _waitUntil({
    isDone: async () => {
      const isOffline = await _isOfflineTextShown();
      const { identity } = await _readStoredSession();
      return !isOffline && identity.lastCheck > lastCheck;
    },
    failure: "The session did not renew after the network came back",
    timeoutMs: RENEWAL_TIMEOUT_MS,
  });
}

async function _quit(): Promise<void> {
  const pid = await getIncumbentPidFromExecutablePath(BINARY_PATH);
  assert.ok(pid !== undefined, "The driven app must be running");
  const requestFile = join(HOME_DIR, "request-quit");
  await writeFile(requestFile, "");
  await _waitUntil({
    isDone: () => {
      return !_isRunning(pid);
    },
    failure: "The app did not quit",
  });
  // The next start must neither quit nor sign in on its own.
  await Promise.all([
    rm(requestFile),
    rm(join(HOME_DIR, "request-sign-in")),
    rm(join(HOME_DIR, "signed-in")),
  ]);
}

async function _isDriverReady(): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${DRIVER_PORT}/status`);
    const status = (await response.json()) as { value?: { ready?: boolean } };
    return status.value?.ready === true;
  } catch {
    return false;
  }
}

/** Starts the same build in the same run folder, without any credentials. */
async function _reopen(): Promise<ReopenedApp> {
  const {
    AVANDAR_DRIVER_SEED_EMAIL: _email,
    AVANDAR_DRIVER_SEED_PASSWORD: _password,
    ...env
  } = process.env;
  const child = spawn(BINARY_PATH, [], {
    env: {
      ...env,
      ...makeIsolatedUserHomeEnv({
        userDir: HOME_DIR,
        includeTauriDataDir: true,
      }),
      TAURI_WEBDRIVER_PORT: DRIVER_PORT,
      WDIO_EMBEDDED_SERVER: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  [child.stdout, child.stderr].forEach((stream) => {
    stream.setEncoding("utf8").on("data", (text: string) => {
      output += text;
    });
  });
  await _waitUntil({ isDone: _isDriverReady, failure: "The app did not open" });
  await browser.reloadSession();
  await browser.switchToWindow(await browser.getWindowHandle());
  return {
    child,
    readOutput: () => {
      return output;
    },
  };
}

async function _signOut(): Promise<void> {
  const buttons = await $$("button").getElements();
  for (const button of buttons) {
    if ((await button.getText()) === "Sign out") {
      await button.click();
      return;
    }
  }
  assert.fail("The window must offer to sign out");
}

describe("packaged native session", () => {
  let relay: Relay | undefined;
  let reopened: ReopenedApp | undefined;

  before(async () => {
    assert.ok(HOME_DIR && BINARY_PATH && DRIVER_PORT, "Run with driver:run");
    assert.ok(
      UPSTREAM_URL && SEED_EMAIL && SEED_PASSWORD,
      "Set AVANDAR_DRIVER_UPSTREAM_URL and the seed user of the local stack",
    );
    assert.ok(
      isRelayUpstreamUrl(UPSTREAM_URL),
      "AVANDAR_DRIVER_UPSTREAM_URL must be on this computer, with a port",
    );
    relay = await _openRelay();
  });

  after(async () => {
    await relay?.close();
    const sessionBrowser = browser as DeleteSessionOverwrite;
    sessionBrowser.overwriteCommand("deleteSession", async (deleteSession) => {
      const result = await deleteSession();
      reopened?.child.kill();
      return result;
    });
  });

  it("keeps the person through a quit and a lost network until they sign out", async () => {
    const startup = await DesktopStartupChecks.waitForDesktopStart();
    assert.ok(!existsSync(CREDENTIAL_FILE), "A run must start signed out");
    await recordSessionPhase({
      phase: "ready",
      patch: { observedTextBefore: startup },
    });

    await _signIn();
    const person = await _waitForPerson();
    await captureSessionScreenshot("session-online.png");
    await recordSessionPhase({ phase: "interact" });

    await _quit();
    assert.ok(existsSync(CREDENTIAL_FILE), "The sign-in must survive a quit");
    const kept = await _readStoredSession();
    await relay?.close();
    relay = undefined;
    reopened = await _reopen();
    assert.equal(await _waitForPerson(), person);
    await _waitUntil({
      isDone: _isOfflineTextShown,
      failure: "The window did not show that the app is offline",
    });
    await captureSessionScreenshot("session-offline.png");

    relay = await _openRelay();
    await _waitForRenewal(kept.identity.lastCheck);
    assert.equal(await _waitForPerson(), person);
    const renewed = await _readStoredSession();

    await _signOut();
    await $(CONTINUE_SELECTOR).waitForDisplayed({ timeout: STEP_TIMEOUT_MS });
    const name = person.replace("Signed in as ", "");
    assert.ok(!(await readVisibleText("body")).includes(name));
    // The window shows the sign-out before the store has removed the entry.
    await _waitUntil({
      isDone: () => {
        return !existsSync(CREDENTIAL_FILE);
      },
      failure: "Sign-out must remove the sign-in",
    });
    (await _readAppLogs(reopened)).forEach((log) => {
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
