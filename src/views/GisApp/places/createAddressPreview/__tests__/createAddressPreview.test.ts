// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CANDIDATE,
  POINT,
  createMapDouble,
  createMarker,
  marker,
  mountMapChrome,
} from "./createAddressPreviewTestFixtures";
import type { MarkerOptions } from "maplibre-gl";

const { createAddressPreview } = await import("../createAddressPreview");

describe("createAddressPreview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    marker.setLngLat.mockReturnValue(marker);
    marker.addTo.mockReturnValue(marker);
  });

  it("shows a numbered noninteractive marker in view without moving the camera", () => {
    const { map, mapInstance } = createMapDouble(true);
    const preview = createAddressPreview(mapInstance, CANDIDATE, 2, {
      chromeInsetsRef: { current: { left: 80, right: 0, top: 0, bottom: 0 } },
    });
    expect(preview.inView).toBe(true);
    expect(marker.setLngLat).toHaveBeenCalledWith(POINT);
    expect(marker.addTo).toHaveBeenCalledWith(mapInstance);
    expect(map.easeTo).not.toHaveBeenCalled();
    const options: MarkerOptions = createMarker.mock.calls[0]![0];
    expect(options.element).toHaveTextContent("2");
    expect(options.element).toHaveAttribute("aria-hidden", "true");
    expect(options.draggable).toBe(false);
    preview.clear();
    preview.clear();
    expect(marker.remove).toHaveBeenCalledTimes(1);
  });

  it("only centers an off-screen point when asked to show it", () => {
    const { map, mapInstance } = createMapDouble(false);
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1);
    expect(preview.inView).toBe(false);
    expect(map.easeTo).not.toHaveBeenCalled();
    preview.show();
    expect(map.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: POINT }),
    );
    preview.clear();
    preview.show();
    expect(map.easeTo).toHaveBeenCalledTimes(1);
  });

  it.each(["building", "place", "street"] as const)(
    "zooms in to street level when showing a %s match from a wide view",
    (precision) => {
      const { map, mapInstance } = createMapDouble(false);
      const preview = createAddressPreview(
        mapInstance,
        { ...CANDIDATE, precision },
        1,
      );
      expect(map.easeTo).not.toHaveBeenCalled();
      preview.show();
      expect(map.easeTo.mock.calls).toEqual([
        [{ center: POINT, offset: [0, 0], zoom: 14 }],
      ]);
      preview.clear();
    },
  );

  it.each([
    { precision: "building", zoom: 14 },
    { precision: "building", zoom: 17 },
    { precision: "district", zoom: 10 },
    { precision: "city", zoom: 10 },
    { precision: "region", zoom: 10 },
    { precision: "postcode", zoom: 10 },
    { precision: "country", zoom: 10 },
    { precision: "unknown", zoom: 10 },
    { precision: undefined, zoom: 10 },
  ] as const)(
    "keeps zoom $zoom when showing a match with $precision precision",
    ({ precision, zoom }) => {
      const { map, mapInstance } = createMapDouble(false);
      map.getZoom.mockReturnValue(zoom);
      const preview = createAddressPreview(
        mapInstance,
        { ...CANDIDATE, precision },
        1,
      );
      preview.show();
      expect(map.easeTo).toHaveBeenCalledTimes(1);
      expect(map.easeTo.mock.calls[0]![0]).not.toHaveProperty("zoom");
      preview.clear();
    },
  );

  it.each([
    {
      name: "centered popover",
      canvas: new DOMRect(100, 200, 100, 100),
      dialog: new DOMRect(130, 220, 40, 80),
      offset: [-35, 0],
    },
    {
      name: "short narrow viewport with left-aligned popover",
      canvas: new DOMRect(100, 200, 90, 60),
      dialog: new DOMRect(100, 200, 60, 60),
      offset: [30, 0],
    },
    {
      name: "short narrow viewport with RTL-side popover",
      canvas: new DOMRect(100, 200, 90, 60),
      dialog: new DOMRect(130, 200, 60, 60),
      offset: [-30, 0],
    },
  ])(
    "positions a shown marker in open canvas: $name",
    ({ canvas, dialog, offset }) => {
      const { map, mapInstance, canvas: canvasElement } = createMapDouble(true);
      vi.mocked(canvasElement.getBoundingClientRect).mockReturnValue(canvas);
      map.project.mockReturnValue({
        x: canvas.width / 2,
        y: canvas.height / 2,
      });
      const dialogElement = document.createElement("div");
      vi.spyOn(dialogElement, "getBoundingClientRect").mockReturnValue(dialog);
      const preview = createAddressPreview(
        mapInstance,
        { ...CANDIDATE, precision: "building" },
        1,
        { avoidElement: dialogElement },
      );
      expect(preview.inView).toBe(false);
      expect(map.easeTo).not.toHaveBeenCalled();
      preview.show();
      expect(map.easeTo).toHaveBeenCalledWith({
        center: POINT,
        offset,
        zoom: 14,
      });
      preview.clear();
    },
  );

  it.each([
    {
      direction: "ltr",
      dialogLeft: 350,
      hiddenPointX: 150,
      expectedOffset: [273, -19],
    },
    {
      direction: "rtl",
      dialogLeft: 330,
      hiddenPointX: 650,
      expectedOffset: [-273, -19],
    },
  ])(
    "avoids the large layers column and popover in $direction",
    ({ direction, dialogLeft, hiddenPointX, expectedOffset }) => {
      const { map, mapInstance, canvas } = createMapDouble(true);
      canvas.style.direction = direction;
      document.body.append(canvas);
      vi.mocked(canvas.getBoundingClientRect).mockReturnValue(
        new DOMRect(100, 200, 800, 500),
      );
      map.project.mockReturnValue({ x: hiddenPointX, y: 250 });
      const panel = document.createElement("div");
      vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(
        new DOMRect(dialogLeft, 250, 320, 340),
      );
      const hitTest = vi
        .spyOn(document, "elementFromPoint")
        .mockImplementation((x) => {
          const isBehindLayers = direction === "ltr" ? x < 400 : x > 600;
          return isBehindLayers ? panel : canvas;
        });
      const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
        avoidElement: panel,
        chromeInsetsRef: {
          current: { left: 300, right: 24, top: 50, bottom: 88 },
        },
      });
      try {
        expect(preview.inView).toBe(false);
        expect(map.easeTo).not.toHaveBeenCalled();
        preview.show();
        expect(map.easeTo).toHaveBeenCalledWith(
          expect.objectContaining({ center: POINT, offset: expectedOffset }),
        );
      } finally {
        preview.clear();
        hitTest.mockRestore();
        canvas.remove();
      }
    },
  );

  it.each([
    { name: "below a short Layers panel", point: { x: 150, y: 350 } },
    { name: "in blank space along the bottom edge", point: { x: 800, y: 650 } },
  ])(
    "recognizes exposed map pixels $name despite camera-fit clearance",
    ({ point }) => {
      const { map, mapInstance, canvas } = createMapDouble(true);
      const { surface } = mountMapChrome(canvas);
      vi.mocked(canvas.getBoundingClientRect).mockReturnValue(
        new DOMRect(100, 200, 1000, 700),
      );
      map.project.mockReturnValue(point);
      const hitTest = vi
        .spyOn(document, "elementFromPoint")
        .mockReturnValue(canvas);
      const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
        chromeInsetsRef: {
          current: { left: 344, right: 24, top: 72, bottom: 88 },
        },
      });
      try {
        expect(preview.inView).toBe(true);
        expect(map.easeTo).not.toHaveBeenCalled();
      } finally {
        preview.clear();
        hitTest.mockRestore();
        surface.remove();
      }
    },
  );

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

  it("keeps failed show feedback outside instead of claiming visibility", () => {
    const { map, mapInstance, listeners } = createMapDouble(false);
    const onViewChange = vi.fn();
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
      onViewChange,
    });
    map.easeTo.mockImplementation(() => {
      throw new Error("Map was removed");
    });
    expect(() => {
      preview.show();
    }).not.toThrow();
    expect(preview.inView).toBe(false);
    expect(onViewChange).not.toHaveBeenCalledWith(true);
    expect(listeners.size).toBe(0);
  });

  it("falls back to ordinary centering when offset geometry is unavailable", () => {
    const { map, mapInstance } = createMapDouble(false);
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1);
    vi.spyOn(map, "getPadding").mockImplementation(() => {
      throw new Error("Geometry unavailable");
    });
    preview.show();
    expect(map.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: POINT, offset: [0, 0] }),
    );
    expect(preview.inView).toBe(false);
    preview.clear();
  });

  it("disposes the marker and reports lost visibility when the map is removed", () => {
    const { map, mapInstance, listeners } = createMapDouble(true);
    const onViewChange = vi.fn();
    const preview = createAddressPreview(mapInstance, CANDIDATE, 1, {
      onViewChange,
    });
    const staleUpdate = listeners.get("move");
    listeners.get("remove")?.();
    expect(onViewChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(preview.inView).toBe(false);
    expect(listeners.size).toBe(0);
    staleUpdate?.();
    expect(onViewChange).toHaveBeenCalledTimes(1);
    preview.show();
    preview.clear();
    expect(marker.remove).toHaveBeenCalledTimes(1);
    expect(map.easeTo).not.toHaveBeenCalled();
  });

  it("has harmless preview actions if no map exists", () => {
    const preview = createAddressPreview(undefined, CANDIDATE, 1);
    expect(preview.inView).toBe(false);
    expect(() => {
      preview.show();
      preview.clear();
    }).not.toThrow();
    expect(createMarker).not.toHaveBeenCalled();
  });
});
