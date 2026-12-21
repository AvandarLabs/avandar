import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCaptionRect,
  chooseCaptionPlacement,
  getOverlapArea,
} from "../lib/placement.mjs";

const viewport = { width: 1600, height: 1000 };
const captionSize = { width: 900, height: 80 };

describe("getOverlapArea", () => {
  it("returns 0 for rects that do not touch", () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 20, y: 20, width: 10, height: 10 };
    assert.equal(getOverlapArea(a, b), 0);
  });

  it("returns the shared area for overlapping rects", () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 5, y: 5, width: 10, height: 10 };
    assert.equal(getOverlapArea(a, b), 25);
  });
});

describe("buildCaptionRect", () => {
  it("centers a bottom caption above the bottom margin", () => {
    const rect = buildCaptionRect("bottom", captionSize, viewport, 28);
    assert.deepEqual(rect, { x: 350, y: 892, width: 900, height: 80 });
  });

  it("places a top caption below the top margin", () => {
    const rect = buildCaptionRect("top", captionSize, viewport, 28);
    assert.deepEqual(rect, { x: 350, y: 28, width: 900, height: 80 });
  });
});

describe("chooseCaptionPlacement", () => {
  it("keeps the preferred bottom placement when nothing is in focus", () => {
    const placement = chooseCaptionPlacement({
      captionSize,
      viewport,
      focusRects: [],
    });
    assert.equal(placement, "bottom");
  });

  it("moves the caption to the top when a click target is under it", () => {
    const clickTarget = { x: 700, y: 920, width: 120, height: 36 };
    const placement = chooseCaptionPlacement({
      captionSize,
      viewport,
      focusRects: [clickTarget],
    });
    assert.equal(placement, "top");
  });

  it("keeps the caption at the bottom when the focus is at the top", () => {
    const toolbarButton = { x: 700, y: 40, width: 120, height: 36 };
    const placement = chooseCaptionPlacement({
      captionSize,
      viewport,
      focusRects: [toolbarButton],
    });
    assert.equal(placement, "bottom");
  });

  it("picks the placement that covers less when both cover something", () => {
    const smallTop = { x: 700, y: 40, width: 20, height: 20 };
    const largeBottom = { x: 400, y: 880, width: 600, height: 100 };
    const placement = chooseCaptionPlacement({
      captionSize,
      viewport,
      focusRects: [smallTop, largeBottom],
    });
    assert.equal(placement, "top");
  });

  it("honors a preferred top placement when it is clear", () => {
    const placement = chooseCaptionPlacement({
      captionSize,
      viewport,
      focusRects: [],
      preferred: "top",
    });
    assert.equal(placement, "top");
  });

  it("treats a rect within the clearance gap as covered", () => {
    const justAbove = { x: 700, y: 860, width: 100, height: 20 };
    const placement = chooseCaptionPlacement({
      captionSize,
      viewport,
      focusRects: [justAbove],
    });
    assert.equal(placement, "top");
  });
});
