// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import chromeCss from "@/views/GisApp/shell/MapShell/MapShell.module.css";
import { AddressPreviewGeometry } from "./AddressPreviewGeometry";

const INSETS = { left: 312, right: 24, top: 80, bottom: 88 };
const PADDING = { left: 0, right: 0, top: 0, bottom: 0 };
const DIALOG = new DOMRect(140, 80, 320, 192);
const CARD = new DOMRect(80, 150, 440, 72);
const SLIDER = new DOMRect(92, 230, 420, 34);

function _mountMap() {
  const canvas = document.createElement("canvas");
  const surface = document.createElement("div");
  surface.className = chromeCss.mapShellSurface!;
  const chrome = document.createElement("div");
  chrome.className = chromeCss.mapShellChrome!;
  surface.append(canvas, chrome);
  document.body.append(surface);
  const geometry: AddressPreviewGeometry = {
    element: canvas,
    canvas: new DOMRect(0, 0, 600, 360),
    marker: new DOMRect(288, 20, 24, 24),
    avoid: DIALOG,
  };
  return { geometry, surface, chrome };
}

function _mountGroup({
  chrome,
  className,
}: {
  chrome: Element;
  className: string;
}): HTMLDivElement {
  const group = document.createElement("div");
  group.className = className;
  chrome.append(group);
  return group;
}

function _mountPaintedChild({
  group,
  bounds,
}: {
  group: Element;
  bounds: DOMRect;
}): HTMLDivElement {
  const child = document.createElement("div");
  vi.spyOn(child, "getBoundingClientRect").mockReturnValue(bounds);
  group.append(child);
  return child;
}

describe("address preview geometry", () => {
  it("recognizes the transparent gap between painted top-bar clusters", () => {
    const { geometry, surface, chrome } = _mountMap();
    const topBar = _mountGroup({
      chrome,
      className: chromeCss.mapShellTopBar!,
    });
    const leftCluster = _mountPaintedChild({
      group: topBar,
      bounds: new DOMRect(8, 8, 180, 48),
    });
    _mountPaintedChild({ group: topBar, bounds: new DOMRect(410, 8, 180, 48) });
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockReturnValue(topBar);
    const stack = vi.fn((): Element[] => {
      return [topBar, geometry.element];
    });
    const originalStack = Object.getOwnPropertyDescriptor(
      document,
      "elementsFromPoint",
    );
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: stack,
    });
    try {
      expect(AddressPreviewGeometry.isVisible(geometry)).toBe(true);
      stack.mockReturnValue([topBar, leftCluster, geometry.element]);
      expect(AddressPreviewGeometry.isVisible(geometry)).toBe(false);
      hitTest.mockReturnValue(leftCluster);
      expect(
        AddressPreviewGeometry.isVisible({
          ...geometry,
          marker: new DOMRect(30, 20, 24, 24),
        }),
      ).toBe(false);
    } finally {
      if (originalStack) {
        Object.defineProperty(document, "elementsFromPoint", originalStack);
      } else {
        Reflect.deleteProperty(document, "elementsFromPoint");
      }
      hitTest.mockRestore();
      surface.remove();
    }
  });

  it("preserves the preferred camera-fit target when its projected pin is exposed", () => {
    const { geometry, surface } = _mountMap();
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockReturnValue(geometry.element);
    try {
      expect(
        AddressPreviewGeometry.getOffset({
          geometry,
          insets: INSETS,
          padding: PADDING,
        }),
      ).toEqual([218, -4]);
    } finally {
      hitTest.mockRestore();
      surface.remove();
    }
  });

  it("chooses an exposed destination when the expanded status card covers the preferred target", () => {
    const { geometry, surface, chrome } = _mountMap();
    const bottom = _mountGroup({
      chrome,
      className: chromeCss.mapShellBottomCenter!,
    });
    const card = _mountPaintedChild({ group: bottom, bounds: CARD });
    const slider = _mountPaintedChild({ group: bottom, bounds: SLIDER });
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockImplementation((x, y) => {
        if (
          x >= CARD.left &&
          x <= CARD.right &&
          y >= CARD.top &&
          y <= CARD.bottom
        ) {
          return card;
        }
        if (
          x >= SLIDER.left &&
          x <= SLIDER.right &&
          y >= SLIDER.top &&
          y <= SLIDER.bottom
        ) {
          return slider;
        }
        return geometry.element;
      });
    try {
      const offset = AddressPreviewGeometry.getOffset({
        geometry,
        insets: INSETS,
        padding: PADDING,
      });
      expect(offset).toBeDefined();
      const x = 300 + offset![0];
      const y = 180 + offset![1];
      expect(x - 12).toBeGreaterThanOrEqual(312);
      expect(x + 12).toBeLessThanOrEqual(576);
      expect(y - 12).toBeGreaterThanOrEqual(80);
      expect(y + 12).toBeLessThanOrEqual(272);
      [CARD, SLIDER, DIALOG].forEach((bounds) => {
        expect(
          x + 12 <= bounds.left ||
            x - 12 >= bounds.right ||
            y + 12 <= bounds.top ||
            y - 12 >= bounds.bottom,
        ).toBe(true);
      });
    } finally {
      hitTest.mockRestore();
      surface.remove();
    }
  });

  it("uses exposed canvas outside the fit clearance when no safe-area target fits", () => {
    const { geometry, surface, chrome } = _mountMap();
    const covered = new DOMRect(312, 80, 264, 192);
    const card = _mountPaintedChild({ group: chrome, bounds: covered });
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockImplementation((x, y) => {
        return x >= covered.left &&
          x <= covered.right &&
          y >= covered.top &&
          y <= covered.bottom
          ? card
          : geometry.element;
      });
    try {
      const offset = AddressPreviewGeometry.getOffset({
        geometry,
        insets: INSETS,
        padding: PADDING,
      });
      expect(offset).toBeDefined();
      const x = 300 + offset![0];
      const y = 180 + offset![1];
      expect(
        x - 12 >= covered.right ||
          x + 12 <= covered.left ||
          y - 12 >= covered.bottom ||
          y + 12 <= covered.top,
      ).toBe(true);
      expect(x - 12 >= 0 && x + 12 <= 600 && y - 12 >= 0 && y + 12 <= 360).toBe(
        true,
      );
    } finally {
      hitTest.mockRestore();
      surface.remove();
    }
  });

  it("bounds actual hit tests when an unmeasured overlay blocks every candidate", () => {
    const { geometry, surface } = _mountMap();
    const overlay = document.createElement("div");
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockReturnValue(overlay);
    try {
      expect(
        AddressPreviewGeometry.getOffset({
          geometry,
          insets: INSETS,
          padding: PADDING,
        }),
      ).toBeUndefined();
      expect(hitTest.mock.calls.length).toBeLessThanOrEqual(129);
    } finally {
      hitTest.mockRestore();
      surface.remove();
    }
  });

  it("returns no visible destination if an opaque panel covers the whole canvas", () => {
    const { geometry, surface, chrome } = _mountMap();
    const notice = _mountPaintedChild({
      group: chrome,
      bounds: geometry.canvas,
    });
    const hitTest = vi
      .spyOn(document, "elementFromPoint")
      .mockReturnValue(notice);
    try {
      expect(
        AddressPreviewGeometry.getOffset({
          geometry,
          insets: INSETS,
          padding: PADDING,
        }),
      ).toBeUndefined();
    } finally {
      hitTest.mockRestore();
      surface.remove();
    }
  });
});
