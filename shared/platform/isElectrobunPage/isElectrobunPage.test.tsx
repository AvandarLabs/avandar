import { afterEach, describe, expect, it, vi } from "vitest";
import { isElectrobunPage } from "$/platform/isElectrobunPage/isElectrobunPage.ts";

describe("isElectrobunPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("identifies an early Electrobun page", () => {
    expect(isElectrobunPage()).toBe(false);
    vi.stubGlobal("__electrobunWebviewId", 1);
    expect(isElectrobunPage()).toBe(true);
  });
  it("returns false without a window", () => {
    vi.stubGlobal("window", undefined);
    expect(isElectrobunPage()).toBe(false);
  });
});
