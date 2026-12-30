import assert from "node:assert/strict";
import {
  getReachAtX,
  isInside,
  type PaintedShape,
  type Point,
} from "./SedimentPaint";
import { getHillY, type SedimentFacts } from "./sedimentStage";

const CANVAS = { left: 0, top: 0, right: 960, bottom: 600 };

/** How far a hand-drawn foot may stray from the ground it stands on. */
const FOOT_STRAY = 1.5;

/** The point of the body nearest the slope: the end of a leg. */
function _getFoot({ outlines }: PaintedShape): Point {
  const getDepth = ({ x, y }: Point) => {
    return y - getHillY(x);
  };
  return outlines.flat().reduce((lowest, point) => {
    return getDepth(point) > getDepth(lowest) ? point : lowest;
  });
}

/**
 * Fails unless the whole steward is drawn at full strength inside the canvas
 * with their feet on the ground: on the slope's edge, or on the surface that
 * lies behind it.
 */
export function assertStewardInView({
  facts: { drawn, steward },
  context,
}: Readonly<{ facts: SedimentFacts; context: string }>): void {
  ["data-steward-head", "data-steward-body", "data-hand"].forEach((marker) => {
    const parts = steward.filter(({ markers }) => {
      return marker in markers;
    });
    assert.ok(parts.length > 0, `${context}: no ${marker}`);
    parts.forEach((part) => {
      assert.equal(part.opacity, 1, `${context}: faint ${marker}`);
      assert.ok(isInside(part, CANVAS), `${context}: ${marker} is cut off`);
    });
  });
  const surfaces = drawn.shapes.filter(({ markers }) => {
    return "data-slope-surface" in markers;
  });
  steward
    .filter(({ markers }) => {
      return "data-steward-body" in markers;
    })
    .map(_getFoot)
    .forEach(({ x, y }) => {
      const tops = surfaces.flatMap((shape) => {
        return getReachAtX({ shape, x })?.top ?? [];
      });
      const highest = Math.min(getHillY(x), ...tops);
      assert.ok(
        y <= getHillY(x) + FOOT_STRAY && y >= highest - FOOT_STRAY,
        `${context}: a foot at ${y} is off the ground, ${highest} to ${getHillY(x)}`,
      );
    });
}
