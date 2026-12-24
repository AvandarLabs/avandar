// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform.ts";

const fakeBridge = { send: vi.fn(), once: vi.fn() };

describe("waitForPlatform", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    __setIpcBridgeForTests(undefined);
    delete document.documentElement.dataset.avaPlatform;
  });

  it("resolves to web without waiting on a page outside the desktop shell", async () => {
    await expect(waitForPlatform()).resolves.toBe("web");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves to desktop without waiting once the marker and bridge exist", async () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    __setIpcBridgeForTests(fakeBridge);

    await expect(waitForPlatform()).resolves.toBe("desktop");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stays pending in the desktop shell until both the marker and the bridge exist", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    const onSettled = vi.fn();
    const platform = waitForPlatform();
    void platform.finally(onSettled);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSettled).not.toHaveBeenCalled();

    document.documentElement.dataset.avaPlatform = "desktop";
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSettled).not.toHaveBeenCalled();

    __setIpcBridgeForTests(fakeBridge);
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(platform).resolves.toBe("desktop");
  });

  it("rejects when the desktop shell never becomes ready", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    const rejection = expect(waitForPlatform()).rejects.toThrow(
      /desktop app did not finish starting/i,
    );

    await vi.advanceTimersByTimeAsync(60_000);
    await rejection;
  });
});
