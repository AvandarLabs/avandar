import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isRectInViewport,
  normalizeViewport,
} from "../lib/segment/viewport.mjs";

describe("normalizeViewport", () => {
  it("rounds odd dimensions down to even integers", () => {
    assert.deepEqual(normalizeViewport({ width: 801, height: 603 }), {
      width: 800,
      height: 602,
    });
    assert.deepEqual(normalizeViewport({ width: 1600, height: 1000 }), {
      width: 1600,
      height: 1000,
    });
  });

  it("rejects non-finite or too-small dimensions", () => {
    [
      null,
      { width: 0, height: 600 },
      { width: 1, height: 600 },
      { width: -10, height: 600 },
      { width: Number.NaN, height: 600 },
    ].forEach((invalidViewport) => {
      assert.throws(
        () => normalizeViewport(invalidViewport),
        /Viewport|Invalid viewport/,
      );
    });
  });
});

describe("isRectInViewport", () => {
  const viewport = { width: 1600, height: 1000 };

  it("returns true when a non-empty rect intersects the viewport", () => {
    assert.equal(
      isRectInViewport({
        rect: { x: 100, y: 200, width: 200, height: 40 },
        viewport,
      }),
      true,
    );
    assert.equal(
      isRectInViewport({
        rect: { x: -20, y: 10, width: 50, height: 40 },
        viewport,
      }),
      true,
    );
  });

  it("returns false when a rect is completely outside or zero-sized", () => {
    assert.equal(
      isRectInViewport({
        rect: { x: -200, y: 10, width: 100, height: 40 },
        viewport,
      }),
      false,
    );
    assert.equal(
      isRectInViewport({
        rect: { x: 1600, y: 10, width: 100, height: 40 },
        viewport,
      }),
      false,
    );
    assert.equal(
      isRectInViewport({
        rect: { x: 100, y: 100, width: 0, height: 40 },
        viewport,
      }),
      false,
    );
  });
});
