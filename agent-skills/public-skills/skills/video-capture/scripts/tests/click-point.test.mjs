import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getTargetPointFromRect,
  getVisibleCenterFromRects,
} from "../lib/segment/click-point.mjs";

describe("getTargetPointFromRect", () => {
  const rect = { x: 100, y: 200, width: 300, height: 100 };

  it("resolves options.position relative to the element's padding-box corner", () => {
    assert.deepEqual(
      getTargetPointFromRect({ rect, position: { x: 20, y: 10 } }),
      {
        x: 120,
        y: 210,
      },
    );
    assert.deepEqual(
      getTargetPointFromRect({
        rect,
        position: { x: 20, y: 10 },
        borderOffset: { left: 4, top: 6 },
      }),
      { x: 124, y: 216 },
    );
  });
});

describe("getVisibleCenterFromRects", () => {
  const viewport = { width: 800, height: 600 };

  it("uses the center of an element that is fully visible", () => {
    const rect = { x: 100, y: 200, width: 300, height: 100 };
    assert.deepEqual(getVisibleCenterFromRects({ rects: [rect], viewport }), {
      x: 250,
      y: 250,
    });
  });

  it("uses the center of the visible slice of an element taller than the viewport", () => {
    assert.deepEqual(
      getVisibleCenterFromRects({
        rects: [{ x: 0, y: 0, width: 200, height: 2000 }],
        viewport,
      }),
      { x: 100, y: 300 },
    );
    assert.deepEqual(
      getVisibleCenterFromRects({
        rects: [{ x: 700, y: -1900, width: 200, height: 2000 }],
        viewport,
      }),
      { x: 750, y: 50 },
    );
  });

  it("uses the first line a viewer can see of a link that wraps", () => {
    const rects = [
      { x: 300, y: -30, width: 80, height: 20 },
      { x: 0, y: 0, width: 0, height: 20 },
      { x: 300, y: 10, width: 80, height: 20 },
      { x: 0, y: 40, width: 200, height: 20 },
    ];
    assert.deepEqual(getVisibleCenterFromRects({ rects, viewport }), {
      x: 340,
      y: 20,
    });
  });

  it("returns null when no part is on screen", () => {
    const rects = [{ x: 0, y: 700, width: 80, height: 20 }];
    assert.equal(getVisibleCenterFromRects({ rects, viewport }), null);
  });
});
