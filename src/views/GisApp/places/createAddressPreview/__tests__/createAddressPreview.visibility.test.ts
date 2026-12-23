// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CANDIDATE,
  createMapDouble,
  marker,
  mountMapChrome,
} from "./createAddressPreviewTestFixtures";

const { createAddressPreview } = await import("../createAddressPreview");

describe("createAddressPreview visibility updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    marker.setLngLat.mockReturnValue(marker);
    marker.addTo.mockReturnValue(marker);
  });

  it("tracks actual panel occlusion when height changes without inset or camera changes", () => {
    const { map, mapInstance, canvas } = createMapDouble(true);
    const { surface, panel } = mountMapChrome(canvas);
    vi.mocked(canvas.getBoundingClientRect).mockReturnValue(
      new DOMRect(100, 200, 1000, 700),
    );
    map.project.mockReturnValue({ x: 150, y: 350 });
    let panelBottom = 380;
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockImplementation((x, y) => {
        return x < 420 && y < panelBottom ? panel : canvas;
      });
    const observed = new Map<Element, () => void>();
    vi.stubGlobal(
      "ResizeObserver",
      function MockResizeObserver(callback: () => void) {
        return {
          observe: (element: Element) => {
            observed.set(element, callback);
          },
          unobserve: (element: Element) => {
            observed.delete(element);
          },
          disconnect: () => {
            observed.clear();
          },
        };
      },
    );
    const onViewChange = vi.fn();
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
      onViewChange,
    });
    try {
      expect(preview.inView).toBe(true);
      const refreshPanel = observed.get(panel);
      expect(refreshPanel).toBeDefined();
      panelBottom = 600;
      refreshPanel?.();
      expect(preview.inView).toBe(false);
      expect(onViewChange).toHaveBeenLastCalledWith(false);
      panelBottom = 380;
      refreshPanel?.();
      expect(preview.inView).toBe(true);
      expect(onViewChange).toHaveBeenLastCalledWith(true);
      expect(map.easeTo).not.toHaveBeenCalled();
      preview.clear();
      expect(observed.size).toBe(0);
      panelBottom = 600;
      refreshPanel?.();
      expect(onViewChange).toHaveBeenCalledTimes(2);
    } finally {
      preview.clear();
      vi.unstubAllGlobals();
      hitTest.mockRestore();
      surface.remove();
    }
  });

  it("refreshes visibility when a chrome column changes without camera movement", () => {
    const { map, mapInstance, canvas } = createMapDouble(true);
    const { surface, panel } = mountMapChrome(canvas);
    const chromeInsetsRef = {
      current: { left: 0, right: 0, top: 0, bottom: 0 },
    };
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockImplementation((x) => {
        return x < 100 + chromeInsetsRef.current.left ? panel : canvas;
      });
    let refresh: (() => void) | undefined;
    const unsubscribe = vi.fn();
    const onViewChange = vi.fn();
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
      chromeInsetsRef,
      subscribeToChromeInsets: (listener: () => void) => {
        refresh = listener;
        return unsubscribe;
      },
      onViewChange,
    });
    try {
      expect(preview.inView).toBe(true);
      chromeInsetsRef.current = { ...chromeInsetsRef.current, left: 60 };
      refresh?.();
      expect(onViewChange).toHaveBeenLastCalledWith(false);
      expect(preview.inView).toBe(false);
      expect(map.easeTo).not.toHaveBeenCalled();
      preview.clear();
      expect(unsubscribe).toHaveBeenCalledTimes(1);
      chromeInsetsRef.current = { ...chromeInsetsRef.current, left: 0 };
      refresh?.();
      expect(onViewChange).toHaveBeenCalledTimes(1);
    } finally {
      preview.clear();
      hitTest.mockRestore();
      surface.remove();
    }
  });

  it("refreshes visibility after the same-size dialog is repositioned after resize", async () => {
    const { map, mapInstance, listeners } = createMapDouble(true);
    const dialog = document.createElement("div");
    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 200, 30, 30),
    );
    const onViewChange = vi.fn();
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
      avoidElement: dialog,
      onViewChange,
    });
    try {
      expect(preview.inView).toBe(true);
      listeners.get("resize")?.();
      expect(onViewChange).not.toHaveBeenCalled();
      vi.mocked(dialog.getBoundingClientRect).mockReturnValue(
        new DOMRect(135, 235, 30, 30),
      );
      dialog.style.top = "235px";
      await vi.waitFor(() => {
        expect(onViewChange).toHaveBeenLastCalledWith(false);
      });
      expect(preview.inView).toBe(false);
      expect(map.easeTo).not.toHaveBeenCalled();
      preview.clear();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      preview.clear();
      disconnect.mockRestore();
    }
  });

  it("reports visibility changes during map movement and resize until cleared", () => {
    const { map, mapInstance, listeners, canvas } = createMapDouble(true);
    const onViewChange = vi.fn();
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
      onViewChange,
    });
    expect(preview.inView).toBe(true);
    map.project.mockReturnValue({ x: 200, y: 50 });
    listeners.get("move")?.();
    expect(onViewChange).toHaveBeenLastCalledWith(false);
    expect(preview.inView).toBe(false);
    vi.mocked(canvas.getBoundingClientRect).mockReturnValue(
      new DOMRect(100, 200, 300, 100),
    );
    listeners.get("resize")?.();
    expect(onViewChange).toHaveBeenLastCalledWith(true);
    expect(preview.inView).toBe(true);
    const staleUpdate = listeners.get("move");
    preview.clear();
    expect(listeners.size).toBe(0);
    map.project.mockReturnValue({ x: 500, y: 50 });
    staleUpdate?.();
    expect(onViewChange).toHaveBeenCalledTimes(2);
  });
});
