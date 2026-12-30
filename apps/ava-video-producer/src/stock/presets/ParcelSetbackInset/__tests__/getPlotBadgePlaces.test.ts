import assert from "node:assert/strict";
import test from "node:test";
import { getMapBoxFromRect, type Box } from "../getMapBoxFromRect";
import { getPlotBadgePlaces } from "../getPlotBadgePlaces";
import { MAP } from "../setbackPlaces.constants";

type Layout = ReadonlyArray<readonly [number, number, number, number]>;

/** Left, top, width and height of each plot, in units of the input. */
const LAYOUTS: Record<string, Layout> = {
  "one plot over the whole height": [[0, 0, 80, 80]],
  "a corner plot with a neighbor on both other sides": [
    [0, 0, 50, 50],
    [50, 0, 50, 50],
    [0, 50, 80, 50],
  ],
  "the smallest plot in a corner": [
    [0, 0, 5, 5],
    [5, 0, 80, 80],
    [0, 5, 5, 80],
  ],
  "the smallest plot in a slit": [
    [0, 10, 47, 80],
    [47, 48, 5, 5],
    [52, 10, 48, 80],
  ],
  "a small plot whose free side another number could take": [
    [15, 22, 17, 48],
    [32, 11, 61, 70],
    [27, 14, 5, 8],
  ],
  "two small plots side by side on a wide one": [
    [59, 78, 7, 8],
    [12, 9, 47, 76],
    [35, 86, 55, 14],
  ],
};
/** The radius of a number with its line. */
const REACH = 10;

function _getGap({
  point: { x, y },
  box,
}: Readonly<{ point: { x: number; y: number }; box: Box }>): number {
  return Math.hypot(
    Math.max(0, box.x - x, x - box.x - box.width),
    Math.max(0, box.y - y, y - box.y - box.height),
  );
}

Object.entries(LAYOUTS).forEach(([name, layout]) => {
  test(`every number has a place beside its plot: ${name}`, () => {
    const boxes = layout.map(([x, y, width, height]) => {
      return getMapBoxFromRect({ x, y, width, height });
    });
    const places = getPlotBadgePlaces(boxes);
    const { card } = MAP;
    places.forEach((point, index) => {
      const { x, y } = point;
      assert.ok(x - REACH >= card.x && x + REACH <= card.x + card.width);
      assert.ok(y - REACH >= card.y && y + REACH <= card.y + card.height);
      boxes.forEach((box, other) => {
        const gap = _getGap({ point, box });
        // Only the rim may reach over the border of a close neighbor.
        assert.ok(gap >= (other === index ? REACH : 8), `${index} ${gap}`);
      });
      places.slice(index + 1).forEach((later) => {
        assert.ok(Math.hypot(x - later.x, y - later.y) >= 2 * REACH);
      });
    });
  });
});

test("a number between two close neighbors stands as clear as it can", () => {
  const boxes = [
    { x: 0, y: 10, width: 45, height: 80 },
    { x: 45, y: 48, width: 10, height: 5 },
    { x: 55, y: 10, width: 45, height: 80 },
  ].map(getMapBoxFromRect);
  const [, point] = getPlotBadgePlaces(boxes);
  const gaps = [boxes[0], boxes[2]].map((box) => {
    return _getGap({ point, box });
  });
  // The way between them is 34 wide.
  assert.ok(Math.min(...gaps) >= 14, gaps.join(" "));
});
