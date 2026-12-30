import assert from "node:assert/strict";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import {
  getSegmentsFromPath,
  type PathSegment,
} from "../../PrivateCaseConversation/__tests__/getSegmentsFromPath";
import { getBriefLetters } from "../getBriefLetters";
import { getTheme, type HandoffFrame } from "./handoffStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../SealedHandoff.schema";

/** Whether a flap covers any part of a box on the envelope. */
function _isUnderFlap({
  box,
  tips: { lower, side, top },
}: Readonly<{ box: Box; tips: HandoffFrame["tips"] }>): boolean {
  // Each flap is widest on its own edge, and reaches furthest at its tip.
  const [x, y] = [
    Math.min(box.right, Math.max(box.left, 268)),
    Math.min(box.bottom, Math.max(box.top, 133)),
  ];
  const [alongX, alongY] = [
    1 - Math.abs(x / 268 - 1),
    1 - Math.abs(y / 133 - 1),
  ];
  return (
    box.left < side * alongY ||
    box.right > 536 - side * alongY ||
    box.top < top * alongX ||
    box.bottom > 266 - (266 - lower) * alongX
  );
}

/** Where every line drawn around a flap runs, on the envelope. */
function _getOutlinePoints({ markup }: Readonly<HandoffFrame>): {
  points: Array<{ x: number; y: number }>;
  reach: number;
} {
  const start = markup.indexOf("<g data-cover-progress=");
  const flaps = markup.slice(start, markup.indexOf("<g data-exterior-address"));
  const lines = [...flaps.matchAll(/<path[^>]*>/g)].filter(([tag]) => {
    return / stroke-width="/.test(tag);
  });
  // The top flap stands behind the sheet once it is all the way up.
  assert.ok(lines.length >= 2, "a flap without an outline");
  return {
    points: lines.flatMap(([tag]) => {
      const { d } = SvgFrames.getSvgAttributes(tag);
      return getSegmentsFromPath(d).flatMap(_getPointsAlong);
    }),
    reach: Number(lines[0][0].match(/ stroke-width="([^"]*)"/)![1]) / 2,
  };
}

/** Points along a line or a curve, at most about a quarter of a unit apart. */
function _getPointsAlong({
  points,
}: Readonly<PathSegment>): Array<{ x: number; y: number }> {
  const numSteps = 1200;
  return Array.from({ length: numSteps + 1 }, (_, step) => {
    const t = step / numSteps;
    // De Casteljau's construction, for any number of control points.
    return points.slice(1).reduce((row) => {
      return row.slice(1).map((point, index) => {
        return {
          x: row[index].x + t * (point.x - row[index].x),
          y: row[index].y + t * (point.y - row[index].y),
        };
      });
    }, points)[0];
  });
}

/**
 * Whether every letter of the brief is out from under the flaps, and out from
 * under the lines around them as they are drawn.
 */
export function isBriefReadable({
  frame,
  input,
  themeName,
}: Readonly<{
  frame: HandoffFrame;
  input: Input;
  themeName: string;
}>): boolean {
  const role = getTheme(themeName).semantic.text.graphic.data;
  const letters = getBriefLetters({ brief: input.brief, role });
  if (
    letters.some((box) => {
      return _isUnderFlap({ box, tips: frame.tips });
    })
  ) {
    return false;
  }
  const { points, reach } = _getOutlinePoints(frame);
  return letters.every(({ left, top, right, bottom }) => {
    return points.every(({ x, y }) => {
      const away = Math.hypot(
        Math.max(0, left - x, x - right),
        Math.max(0, top - y, y - bottom),
      );
      return away >= reach;
    });
  });
}
