// @vitest-environment happy-dom
/**
 * Unit tests for `waitForPlatform` and `isDesktopHost`, covering web fast
 * paths, delayed desktop signals, missing bridge timeouts, and abort cleanup.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import {
  isDesktopHost,
  waitForPlatform,
} from "$/platform/waitForPlatform/waitForPlatform.ts";

const fakeBridge = { send: vi.fn(), once: vi.fn() };

function _publishMarker(): void {
  document.documentElement.dataset.avaPlatform = "desktop";
}

function _publishBridge(): void {
  __setIpcBridgeForTests(fakeBridge);
}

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

  it("reports web when neither the Electrobun ID nor desktop marker exists", () => {
    expect(isDesktopHost()).toBe(false);
  });

  it("reports a desktop host when the Electrobun ID exists before the marker", () => {
    vi.stubGlobal("__electrobunWebviewId", 1);

    expect(isDesktopHost()).toBe(true);
  });

  it("reports a desktop host when the marker arrives after module import", () => {
    expect(isDesktopHost()).toBe(false);

    document.documentElement.dataset.avaPlatform = "desktop";

    expect(isDesktopHost()).toBe(true);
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

  it("rejects after 30 s when the marker exists without a bridge and resolves after restore", async () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    const rejection = expect(waitForPlatform()).rejects.toThrow(
      /desktop app did not finish starting/i,
    );

    await vi.advanceTimersByTimeAsync(30_000);
    await rejection;

    __setIpcBridgeForTests(fakeBridge);
    await expect(waitForPlatform()).resolves.toBe("desktop");
  });

  it("cancels its poll timer and rejects promptly when aborted", async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(waitForPlatform(preAborted.signal)).rejects.toMatchObject({
      name: "AbortError",
    });

    vi.stubGlobal("__electrobunWebviewId", 1);
    const controller = new AbortController();
    const waiting = waitForPlatform(controller.signal);

    await vi.advanceTimersByTimeAsync(50);
    controller.abort();

    await expect(waiting).rejects.toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ["marker", "bridge", _publishMarker, _publishBridge],
    ["bridge", "marker", _publishBridge, _publishMarker],
  ])(
    "holds a page with Electrobun ID 0 until the %s and then the %s exist",
    async (_firstName, _secondName, publishFirst, publishSecond) => {
      vi.stubGlobal("__electrobunWebviewId", 0);
      expect(isDesktopHost()).toBe(true);
      const onSettled = vi.fn();
      const platform = waitForPlatform();
      void platform.finally(onSettled);

      publishFirst();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(onSettled).not.toHaveBeenCalled();

      publishSecond();
      await vi.advanceTimersByTimeAsync(25);
      await expect(platform).resolves.toBe("desktop");
    },
  );

  it("removes every abort listener it added once the desktop page is ready", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    const { signal } = new AbortController();
    const addListener = vi.spyOn(signal, "addEventListener");
    const removeListener = vi.spyOn(signal, "removeEventListener");
    const platform = waitForPlatform(signal);

    await vi.advanceTimersByTimeAsync(100);
    _publishMarker();
    _publishBridge();
    await vi.advanceTimersByTimeAsync(25);
    await expect(platform).resolves.toBe("desktop");

    const listenersOf = (calls: ReadonlyArray<readonly unknown[]>) => {
      return calls.map(([, listener]) => {
        return listener;
      });
    };
    expect(addListener).toHaveBeenCalled();
    expect(listenersOf(removeListener.mock.calls)).toEqual(
      listenersOf(addListener.mock.calls),
    );
  });

  it("does not clear the poll timer on a second abort", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    const controller = new AbortController();
    const waiting = waitForPlatform(controller.signal);
    await vi.advanceTimersByTimeAsync(50);
    controller.abort();
    await expect(waiting).rejects.toMatchObject({ name: "AbortError" });

    // A listener still attached would clear its timer again on a second event.
    const clearTimer = vi.spyOn(globalThis, "clearTimeout");
    try {
      controller.signal.dispatchEvent(new Event("abort"));
      expect(clearTimer).not.toHaveBeenCalled();
    } finally {
      clearTimer.mockRestore();
    }
  });

  it("rejects a ready desktop wait that is aborted before it returns", async () => {
    _publishMarker();
    _publishBridge();
    const controller = new AbortController();

    const platform = waitForPlatform(controller.signal);
    controller.abort();

    await expect(platform).rejects.toMatchObject({ name: "AbortError" });
  });
});
