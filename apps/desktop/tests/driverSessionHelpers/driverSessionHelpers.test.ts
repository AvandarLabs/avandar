import { afterEach, expect, it, vi } from "vitest";
import {
  DesktopStartupChecks,
  assertAppLogIsPrivate,
  assertNoAlert,
} from "./driverSessionHelpers";

const { execute, waitUntil, isExisting } = vi.hoisted(() => {
  return { execute: vi.fn(), waitUntil: vi.fn(), isExisting: vi.fn() };
});

vi.mock("@wdio/globals", () => {
  return {
    browser: { execute, waitUntil },
    $: () => {
      return {
        isExisting,
        waitForDisplayed: async () => {},
        waitForExist: async () => {},
      };
    },
  };
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function _mockFrameSampling(visibilityState: DocumentVisibilityState): void {
  vi.stubGlobal("window", { __desktopFrames: [] });
  vi.stubGlobal("document", { visibilityState });
  execute.mockImplementation(async (sample, selector) => {
    return selector ? "Continue in your browser" : sample();
  });
  waitUntil.mockImplementation(async (condition, options) => {
    if (!(await condition())) {
      vi.stubGlobal("document", { visibilityState });
      if (await condition()) {
        return;
      }
      throw new Error(options.timeoutMsg);
    }
  });
}

it("reports the last hidden sample when the first frame never appears", async () => {
  _mockFrameSampling("hidden");
  vi.stubGlobal("document", { visibilityState: "visible" });

  await expect(DesktopStartupChecks.waitForDesktopStart()).rejects.toThrow(
    "Missing first rendered desktop frame (last document visibility: hidden)",
  );
});

it("reports visible with the original elapsed time when the first frame is late", async () => {
  _mockFrameSampling("visible");
  const frames = [{ state: "signedOut", elapsedMs: 2000 }];
  vi.stubGlobal("window", { __desktopFrames: frames });

  await expect(DesktopStartupChecks.waitForDesktopStart()).rejects.toThrow(
    `First visible desktop content exceeded two seconds (last document visibility: visible): ${JSON.stringify(frames)}`,
  );
});

it("returns the original trace when the first frame arrives within two seconds", async () => {
  _mockFrameSampling("visible");
  const frames = [{ state: "signedOut", elapsedMs: 1999 }];
  vi.stubGlobal("window", { __desktopFrames: frames });

  await expect(DesktopStartupChecks.waitForDesktopStart()).resolves.toBe(
    JSON.stringify(frames),
  );
});

it("names the alert that a check did not expect", async () => {
  isExisting.mockResolvedValue(true);
  execute.mockResolvedValue("Local query engine needs attention\nRetry");
  await expect(assertNoAlert()).rejects.toThrow(
    "Unexpected alert: Local query engine needs attention Retry",
  );

  isExisting.mockResolvedValue(false);
  await expect(assertNoAlert()).resolves.toBeUndefined();
});

const STARTED_LOG =
  "2026-01-01 INFO service: avandar-driver: isolated observation\n";
const PRIVATE_TEXTS = { "the name": "Seed Person", "the password": "s3ed-pw" };

it("accepts the log of a started app without private text", () => {
  expect(() => {
    assertAppLogIsPrivate({ log: STARTED_LOG, privateTexts: PRIVATE_TEXTS });
  }).not.toThrow();
});

it.each([
  { problem: "an empty log", log: "", message: /did not print/ },
  {
    problem: "a log that the app did not write",
    log: "2026-01-01 WARN webdriver: request failed\n",
    message: /did not print/,
  },
  {
    problem: "a signed token",
    log: `${STARTED_LOG}eyJhbGciOiJI.eyJzdWIiOiIx.c2lnbmF0dXJl`,
    message: /a JWT/,
  },
  {
    problem: "a token whose header is not JSON",
    log: `${STARTED_LOG}h.eyJzdWIiOiIx.2`,
    message: /a JWT/,
  },
  {
    problem: "a private text",
    log: `${STARTED_LOG}login with s3ed-pw`,
    message: /^The app log contains the password$/,
  },
])("rejects $problem", ({ log, message }) => {
  expect(() => {
    assertAppLogIsPrivate({ log, privateTexts: PRIVATE_TEXTS });
  }).toThrow(message);
});

it("rejects a private text that this run does not know", () => {
  expect(() => {
    assertAppLogIsPrivate({
      log: STARTED_LOG,
      privateTexts: { "the email address": "" },
    });
  }).toThrow(/email address/);
});
