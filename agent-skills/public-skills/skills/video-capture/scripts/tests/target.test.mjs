import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getClickFocusRectFromTarget } from "../lib/segment/target.mjs";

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
