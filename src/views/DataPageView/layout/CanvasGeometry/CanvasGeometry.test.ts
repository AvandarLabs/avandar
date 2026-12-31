import { describe, expect, it } from "vitest";
import { CanvasGeometry } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import type { CanvasItemBox } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";

const BOX: CanvasItemBox = { x: 120, y: 40, width: 480, height: 200 };
const SURFACE = { width: 1000, height: 400 };

describe("CanvasGeometry.makePhysicalRectFromBox", () => {
  it("mirrors an item across the surface in a right-to-left page", () => {
    const leftToRight = CanvasGeometry.makePhysicalRectFromBox({
      box: BOX,
      surfaceWidth: SURFACE.width,
      direction: "ltr",
    });
    const rightToLeft = CanvasGeometry.makePhysicalRectFromBox({
      box: BOX,
      surfaceWidth: SURFACE.width,
      direction: "rtl",
    });

    expect(leftToRight.x).toBeCloseTo(100);
    expect(rightToLeft.x).toBeCloseTo(500);
  });
});

describe("CanvasGeometry.makeBoxFromPhysicalRect", () => {
  it.each(["ltr", "rtl"] as const)(
    "reads back the box an item was drawn from in %s",
    (direction) => {
      const rect = CanvasGeometry.makePhysicalRectFromBox({
        box: BOX,
        surfaceWidth: SURFACE.width,
        direction,
      });

      const box = CanvasGeometry.makeBoxFromPhysicalRect({
        rect,
        surface: SURFACE,
        direction,
      });

      expect(box).toEqual(BOX);
    },
  );

  it("pulls an item dropped past the edge back onto the surface", () => {
    const box = CanvasGeometry.makeBoxFromPhysicalRect({
      rect: { x: 900, y: 350, width: 400, height: 200 },
      surface: SURFACE,
      direction: "ltr",
    });

    expect(box).toEqual({ x: 720, y: 200, width: 480, height: 200 });
  });

  it("never rounds an item past the area's end edge", () => {
    const width = 777;
    const { x, width: units } = CanvasGeometry.makeBoxFromPhysicalRect({
      rect: { x: 500, y: 0, width: 277.3, height: 100 },
      surface: { width, height: 400 },
      direction: "ltr",
    });

    expect(x + units).toBeLessThanOrEqual(1200);
  });
});

describe("CanvasGeometry.getNudgedBox", () => {
  it("moves toward the start on ArrowRight in a right-to-left page", () => {
    const box = CanvasGeometry.getNudgedBox({
      box: BOX,
      key: "ArrowRight",
      stepPx: 10,
      surface: SURFACE,
      direction: "rtl",
    });

    expect(box.x).toBe(108);
  });

  it.each(["ltr", "rtl"] as const)(
    "moves an item smaller than a resize allows without resizing it in %s",
    (direction) => {
      const small = { x: 480, y: 40, width: 60, height: 20 };

      const box = CanvasGeometry.getNudgedBox({
        box: small,
        key: "ArrowDown",
        stepPx: 8,
        surface: SURFACE,
        direction,
      });

      expect(box).toEqual({ ...small, y: 48 });
    },
  );
});

describe("CanvasGeometry.getResizedBox", () => {
  it.each([
    ["ltr", 5000],
    ["rtl", -5000],
  ] as const)(
    "stops at the area's end edge without moving the item in %s",
    (direction, x) => {
      const box = CanvasGeometry.getResizedBox({
        box: BOX,
        delta: { x, y: 5000 },
        surface: SURFACE,
        direction,
      });

      expect(box).toEqual({ x: 120, y: 40, width: 1080, height: 360 });
    },
  );

  it.each(["ltr", "rtl"] as const)(
    "keeps a small item's width and place when dragged straight down in %s",
    (direction) => {
      const small = { x: 1100, y: 40, width: 100, height: 20 };

      const box = CanvasGeometry.getResizedBox({
        box: small,
        delta: { x: 0, y: 50 },
        surface: SURFACE,
        direction,
      });

      expect(box).toEqual({ ...small, height: 70 });
    },
  );

  it.each([
    ["ltr", -20],
    ["rtl", 20],
  ] as const)(
    "never enlarges a small item that is dragged inward in %s",
    (direction, x) => {
      const small = { x: 1100, y: 40, width: 100, height: 20 };

      const box = CanvasGeometry.getResizedBox({
        box: small,
        delta: { x, y: -5 },
        surface: SURFACE,
        direction,
      });

      expect(box).toEqual(small);
    },
  );

  it("keeps the start edge in place when the item shrinks in rtl", () => {
    const box = CanvasGeometry.getResizedBox({
      box: BOX,
      delta: { x: 100, y: 0 },
      surface: SURFACE,
      direction: "rtl",
    });

    expect(box).toEqual({ ...BOX, width: 360 });
  });
});

describe("CanvasGeometry.getStackOrder", () => {
  it("reads top to bottom, then from the start within one band", () => {
    const order = CanvasGeometry.getStackOrder([
      { x: 600, y: 12, width: 360, height: 100 },
      { x: 0, y: 300, width: 360, height: 100 },
      { x: 0, y: 20, width: 360, height: 100 },
    ]);

    expect(order).toEqual([2, 0, 1]);
  });

  it("keeps a line together when each item is a little lower", () => {
    const order = CanvasGeometry.getStackOrder([
      { x: 800, y: 0, width: 300, height: 100 },
      { x: 400, y: 24, width: 300, height: 100 },
      { x: 0, y: 48, width: 300, height: 100 },
    ]);

    expect(order).toEqual([1, 0, 2]);
  });
});
