import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getClickFocusRectFromTarget,
  getTargetPointFromRect,
  getVisibleCenterFromRect,
} from "../lib/segment/target.mjs";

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

describe("getVisibleCenterFromRect", () => {
  const viewport = { width: 800, height: 600 };

  it("uses the center of an element that is fully visible", () => {
    const rect = { x: 100, y: 200, width: 300, height: 100 };
    assert.deepEqual(getVisibleCenterFromRect({ rect, viewport }), {
      x: 250,
      y: 250,
    });
  });

  it("uses the center of the visible slice of an element taller than the viewport", () => {
    assert.deepEqual(
      getVisibleCenterFromRect({
        rect: { x: 0, y: 0, width: 200, height: 2000 },
        viewport,
      }),
      { x: 100, y: 300 },
    );
    assert.deepEqual(
      getVisibleCenterFromRect({
        rect: { x: 700, y: -1900, width: 200, height: 2000 },
        viewport,
      }),
      { x: 750, y: 50 },
    );
  });
});

describe("getClickFocusRectFromTarget", () => {
  const rect = { x: 100, y: 200, width: 800, height: 600 };

  it("uses the element rect when no click position offset is given", () => {
    assert.deepEqual(
      getClickFocusRectFromTarget({
        rect,
        point: { x: 500, y: 500 },
        position: null,
      }),
      rect,
    );
  });

  it("centers a focused box around the offset click point when position is given", () => {
    assert.deepEqual(
      getClickFocusRectFromTarget({
        rect,
        point: { x: 140, y: 260 },
        position: { x: 40, y: 60 },
      }),
      { x: 116, y: 236, width: 48, height: 48 },
    );
  });
});
