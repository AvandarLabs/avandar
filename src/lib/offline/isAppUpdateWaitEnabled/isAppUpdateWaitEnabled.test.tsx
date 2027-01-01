import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAppUpdateWaitEnabled } from "@/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled";

describe("isAppUpdateWaitEnabled", () => {
  beforeEach(() => {
    vi.stubEnv("DEV", false);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.avaPlatform;
  });
  it("enables production web pages", () => {
    expect(isAppUpdateWaitEnabled()).toBe(true);
  });
  it("disables development", () => {
    vi.stubEnv("DEV", true);
    expect(isAppUpdateWaitEnabled()).toBe(false);
  });
  it("disables desktop", () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    expect(isAppUpdateWaitEnabled()).toBe(false);
  });
  it("disables early Electrobun pages", () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    expect(isAppUpdateWaitEnabled()).toBe(false);
  });
  it("disables an early Electrobun page whose webview ID is 0", () => {
    vi.stubGlobal("__electrobunWebviewId", 0);
    expect(isAppUpdateWaitEnabled()).toBe(false);
  });
});
