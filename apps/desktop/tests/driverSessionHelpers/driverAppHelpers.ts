/*
 * Quits and starts the packaged app again within one driver run, and reads who
 * is signed in, for the specs that sign in.
 */

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { $, $$, browser } from "@wdio/globals";
import { DRIVER_RUN_ENV } from "../../scripts/driver/driverEvidenceHelpers";
import { makeIsolatedUserHomeEnv } from "../../scripts/driver/driverIsolationHelpers";
import { getIncumbentPidFromExecutablePath } from "../../scripts/driver/driverRunHelpers";
import { isRelayUpstreamUrl } from "../../scripts/driver/makeDriverServiceEnv";
import { deliverLink } from "../../scripts/driver/signIn";
import { readVisibleText } from "./driverSessionHelpers";
import type { DeleteSessionOverwrite } from "./driverSessionHelpers";
import type { Server, Socket } from "node:net";

/** The API address of the build, which the spec can take away from the app. */
export type Relay = { close: () => Promise<void> };

/** The stored session, as far as the specs look at it. */
export type StoredSession = {
  refreshToken: string;
  identity: { lastCheck: number };
};

/** What the window says about the person. */
export type ShownState =
  | "signedOut"
  | "waiting"
  | "online"
  | "offlineKnown"
  | "other";

/** Longest wait for one step of the app or of the system. */
export const STEP_TIMEOUT_MS = 30000;

/** Outlasts the longest pause between two renewals here, 32 seconds. */
const RENEWAL_TIMEOUT_MS = 75000;

const HOME_DIR = process.env[DRIVER_RUN_ENV.userDir] ?? "";
const BINARY_PATH = process.env[DRIVER_RUN_ENV.binaryPath] ?? "";
const DRIVER_PORT = process.env[DRIVER_RUN_ENV.port] ?? "";
const SPEC_PATH = process.env[DRIVER_RUN_ENV.specPath] ?? "";
const WDIO_LOG_DIR = process.env[DRIVER_RUN_ENV.wdioLogDir] ?? "";

/** The entry of the signed-in person in the store of a driver build. */
export const CREDENTIAL_FILE = join(HOME_DIR, "driver-session");

/** The entry of an open sign-in in the store of a driver build. */
export const ATTEMPT_FILE = join(HOME_DIR, "driver-sign-in");

/** File to which WebdriverIO writes what the app that it started prints. */
const STARTED_APP_LOG = /^wdio-\d{4}-.*\.log$/;
const PERSON_SELECTOR = '[role="status"] p';
const SIGNED_IN = /^Signed in as \S/;
const OFFLINE_TEXT = "Avandar cannot reach its server right now.";

const execFileAsync = promisify(execFile);

/** Reads what each app process printed that a spec started itself. */
const _appOutputReaders: Array<() => Promise<string>> = [];

/** The newest app process that a spec started itself. */
let _startedAppPid: number | undefined;

/** Waits until `isDone` is true, and fails with `failure` after the limit. */
export async function waitUntil(options: {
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

/** Fails unless the run has the local services that a sign-in needs. */
export async function assertSignInServices(): Promise<void> {
  assert.ok(HOME_DIR && BINARY_PATH && DRIVER_PORT, "Run with driver:run");
  assert.ok(
    process.env.AVANDAR_DRIVER_SEED_EMAIL &&
      process.env.AVANDAR_DRIVER_SEED_PASSWORD,
    "Set AVANDAR_DRIVER_SEED_EMAIL and AVANDAR_DRIVER_SEED_PASSWORD to the seed user of the local stack",
  );
  assert.ok(
    isRelayUpstreamUrl(process.env.AVANDAR_DRIVER_UPSTREAM_URL ?? ""),
    "AVANDAR_DRIVER_UPSTREAM_URL must be the local stack on this computer, with a port",
  );
  const isWebAppRunning = await fetch(process.env.VITE_APP_URL ?? "").then(
    (response) => {
      return response.ok;
    },
    () => {
      return false;
    },
  );
  assert.ok(isWebAppRunning, "Start the web app on the address of --app-url");
}

/** Forwards the API address of the build to the stack until it is closed. */
export async function openRelay(): Promise<Relay> {
  const upstream = new URL(process.env.AVANDAR_DRIVER_UPSTREAM_URL ?? "");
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
  const { port, hostname } = new URL(process.env.VITE_SUPABASE_API_URL ?? "");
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

/** Whether the window says that the known person is offline. */
export async function isOfflineTextShown(): Promise<boolean> {
  const body = await readVisibleText("body");
  assert.ok(
    !body.includes("Continue in your browser"),
    "A known person must never see the sign-in screen",
  );
  return body.includes(OFFLINE_TEXT);
}

async function _readShownState(): Promise<ShownState> {
  const body = await readVisibleText("body");
  if (body.includes("Signed in as ")) {
    return body.includes(OFFLINE_TEXT) ? "offlineKnown" : "online";
  }
  if (body.includes("Waiting for the browser")) {
    return "waiting";
  }
  return body.includes("Continue in your browser") ? "signedOut" : "other";
}

/**
 * Waits until the window shows `expected`, and returns what it showed last, so
 * that a failed comparison names both.
 */
export async function waitForShownState(
  expected: ShownState,
): Promise<ShownState> {
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  let shown = await _readShownState();
  while (shown !== expected && Date.now() < deadline) {
    await wait(100);
    shown = await _readShownState();
  }
  return shown;
}

/** Waits for the signed-in person and returns the text that names them. */
export async function waitForPerson(): Promise<string> {
  let shown = "";
  await waitUntil({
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

/**
 * Reads the stored session. The app replaces the file in one step, so a read
 * never sees half of it.
 */
export async function readStoredSession(): Promise<StoredSession> {
  const file = await readFile(CREDENTIAL_FILE, "utf8");
  // The entry follows a header line.
  return JSON.parse(file.slice(file.indexOf("\n") + 1)) as StoredSession;
}

/**
 * Waits until the server has confirmed the session after `lastCheck`, and the
 * window shows no offline text.
 */
export async function waitForRenewal(lastCheck: number): Promise<void> {
  await waitUntil({
    isDone: async () => {
      const isOffline = await isOfflineTextShown();
      const { identity } = await readStoredSession();
      return !isOffline && identity.lastCheck > lastCheck;
    },
    failure: "The session did not renew",
    timeoutMs: RENEWAL_TIMEOUT_MS,
  });
}

/** Signs out in the window and waits until the store holds nobody. */
export async function signOutInApp(): Promise<void> {
  const buttons = await $$("button").getElements();
  for (const button of buttons) {
    if ((await button.getText()) === "Sign out") {
      await button.click();
      // The window shows the sign-out before the store has removed the entry.
      await waitUntil({
        isDone: () => {
          return !existsSync(CREDENTIAL_FILE);
        },
        failure: "Sign-out must remove the sign-in",
      });
      return;
    }
  }
  assert.fail("The window must offer to sign out");
}

/** Returns the process of the driven app, which must run. */
export async function getAppPid(): Promise<number> {
  let pid: number | undefined;
  await waitUntil({
    isDone: async () => {
      // On a busy computer the system can take too long for one answer.
      pid = await getIncumbentPidFromExecutablePath(BINARY_PATH);
      return pid !== undefined;
    },
    failure: "The driven app must be running",
  });
  assert.ok(pid !== undefined);
  return pid;
}

/** Fails unless exactly one process of the app shows exactly one window. */
export async function assertOneAppWindow(): Promise<void> {
  const { stdout } = await execFileAsync("/bin/ps", ["-axwwo", "comm="]);
  const processes = stdout.split("\n").filter((command) => {
    return command === BINARY_PATH;
  });
  assert.equal(processes.length, 1, "Exactly one app process must run");
  assert.equal((await browser.getWindowHandles()).length, 1);
}

/**
 * Minimizes the window. The run folder must be that of a spec for which the
 * native fixture watches the focus.
 */
export async function minimizeWindow(): Promise<void> {
  await writeFile(join(HOME_DIR, "request-minimize"), "");
  await waitUntil({
    isDone: () => {
      return existsSync(join(HOME_DIR, "minimized"));
    },
    failure: "The window did not minimize",
  });
}

/** Waits until the window that `minimizeWindow` minimized has the focus. */
export async function waitForRestoredWindow(): Promise<void> {
  await waitUntil({
    isDone: () => {
      return existsSync(join(HOME_DIR, "focused"));
    },
    failure: "The minimized window did not come forward",
  });
}

function _isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Quits the app through its menu, as a person does. */
export async function quitApp(): Promise<void> {
  const pid = await getAppPid();
  const requestFile = join(HOME_DIR, "request-quit");
  await writeFile(requestFile, "");
  await waitUntil({
    isDone: () => {
      return !_isRunning(pid);
    },
    failure: "The app did not quit",
  });
  // The next start must not quit on its own.
  await rm(requestFile);
}

function _makeAppEnv(): Record<string, string> {
  return {
    ...makeIsolatedUserHomeEnv({ userDir: HOME_DIR, includeTauriDataDir: true }),
    [DRIVER_RUN_ENV.userDir]: HOME_DIR,
    [DRIVER_RUN_ENV.specPath]: SPEC_PATH,
    TAURI_WEBDRIVER_PORT: DRIVER_PORT,
    WDIO_EMBEDDED_SERVER: "true",
  };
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

async function _connectToStartedApp(): Promise<void> {
  await waitUntil({ isDone: _isDriverReady, failure: "The app did not open" });
  _startedAppPid = await getAppPid();
  await browser.reloadSession();
  await browser.switchToWindow(await browser.getWindowHandle());
}

/** Starts the same build in the same run folder, without any credentials. */
export async function reopenApp(): Promise<void> {
  const child = spawn(BINARY_PATH, [], {
    env: { PATH: process.env.PATH, ..._makeAppEnv() },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  [child.stdout, child.stderr].forEach((stream) => {
    stream.setEncoding("utf8").on("data", (text: string) => {
      output += text;
    });
  });
  _appOutputReaders.push(async () => {
    return output;
  });
  await _connectToStartedApp();
}

/** Lets the system start the closed app with a link. */
export async function openAppWithLink(link: string): Promise<void> {
  const [stdoutFile, stderrFile] = ["stdout", "stderr"].map((stream) => {
    return join(HOME_DIR, `link-start.${stream}.log`);
  }) as [string, string];
  await deliverLink({
    link,
    coldStart: { env: _makeAppEnv(), stdoutFile, stderrFile },
  });
  _appOutputReaders.push(async () => {
    const streams = await Promise.all(
      [stdoutFile, stderrFile].map((file) => {
        return readFile(file, "utf8");
      }),
    );
    return streams.join("\n");
  });
  await _connectToStartedApp();
}

/** Reads what each app process of this run has printed so far. */
export async function readAppLogs(): Promise<string[]> {
  const names = (await readdir(WDIO_LOG_DIR)).filter((name) => {
    return STARTED_APP_LOG.test(name);
  });
  const startedAppLogs = await Promise.all(
    names.map((name) => {
      return readFile(join(WDIO_LOG_DIR, name), "utf8");
    }),
  );
  return [
    startedAppLogs.join("\n"),
    ...(await Promise.all(
      _appOutputReaders.map((readOutput) => {
        return readOutput();
      }),
    )),
  ];
}

/**
 * Stops the app that a spec started itself, once the WebDriver session has
 * ended. Call it after all tests of the spec.
 */
export function stopAppAfterSession(): void {
  const pid = _startedAppPid;
  if (pid === undefined) {
    return;
  }
  const sessionBrowser = browser as DeleteSessionOverwrite;
  sessionBrowser.overwriteCommand("deleteSession", async (deleteSession) => {
    const result = await deleteSession();
    if (_isRunning(pid)) {
      process.kill(pid);
    }
    return result;
  });
}
