import { afterEach, expect, it, vi } from "vitest";
import { DesktopStartupChecks } from "./driverSessionHelpers";

const { execute, waitUntil } = vi.hoisted(() => {
  return { execute: vi.fn(), waitUntil: vi.fn() };
});

vi.mock("@wdio/globals", () => {
  return {
    browser: { execute, waitUntil },
    $: () => {
      return {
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
