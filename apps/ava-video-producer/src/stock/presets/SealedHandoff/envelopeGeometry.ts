import { Motion } from "../../../motion";
import type { LetterBox } from "./getLetterBoxesFromLayout";
import type { FlapFolds } from "./useHandoffPhases";

/** The closed envelope, in its own coordinates. */
export const HULL = {
  /** The edge the top and lower flaps turn on. */
  width: 536,
  /** The edge the side flaps turn on. */
  height: 266,
};

/** Where the envelope starts, where it lands, and how high it is carried. */
const ROUTE = { fromX: 64, toX: 336, y: 200, lift: 35 };

/** The hull's lower corners once it lies on the tray, on the canvas. */
export const LANDING = {
  /** Its lower left corner. */
  left: ROUTE.toX,
  /** Its lower right corner. */
  right: ROUTE.toX + HULL.width,
  /** Both corners, on the upper edge of the tray. */
  y: ROUTE.y + HULL.height,
};

/**
 * The envelope's place on the canvas along one shallow arc, half an ellipse.
 * It leaves and meets the tray from above, so on the frame before it lands
 * there is still room between the widest outlines of the two.
 */
export function getEnvelopeOffsetFromTravel(travel: number): {
  x: number;
  y: number;
} {
  const height = 2 * Math.sqrt(Math.max(0, travel * (1 - travel)));
  return {
    x: Motion.mix({ t: travel, from: ROUTE.fromX, to: ROUTE.toX }),
    y: ROUTE.y - ROUTE.lift * height,
  };
}

/**
 * Whether the envelope has come down on the tray. The two touch where their
 * outlines do, each of which reaches half its width out of its edge.
 */
export function isOnTray({
  travel,
  strokeWidth,
}: Readonly<{ travel: number; strokeWidth: number }>): boolean {
  const { y } = getEnvelopeOffsetFromTravel(travel);
  return travel > 0.5 && ROUTE.y - y <= strokeWidth;
}

type Point = { x: number; y: number };

/** A flap from one end of the edge it turns on, over its tip, to the other. */
type Triangle = readonly [Point, Point, Point];

/** The triangles of each flap. The side flaps are one on either side. */
function _getTrianglesFromFolds({
  lower,
  sides,
  top,
}: Readonly<FlapFolds>): Record<keyof FlapFolds, readonly Triangle[]> {
  const { width, height } = HULL;
  const [middleX, middleY] = [width / 2, height / 2];
  const lowerY = Motion.mix({ t: lower, from: 350, to: 134 });
  const leftX = Motion.mix({ t: sides, from: -36, to: middleX });
  const topY = Motion.mix({ t: top, from: -84, to: 134 });
  const [topLeft, topRight, lowerLeft, lowerRight] = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: 0, y: height },
    { x: width, y: height },
  ];
  return {
    lower: [[lowerLeft, { x: middleX, y: lowerY }, lowerRight]],
    sides: [
      [topLeft, { x: leftX, y: middleY }, lowerLeft],
      [topRight, { x: width - leftX, y: middleY }, lowerRight],
    ],
    top: [[topLeft, { x: middleX, y: topY }, topRight]],
  };
}

/** One flap's outline, and whether it is folded in over the brief. */
export type Flap = { path: string; isOverBrief: boolean };

function _getPathFromTriangles(triangles: readonly Triangle[]): string {
  return triangles
    .map(([start, tip, end]) => {
      return `M${start.x} ${start.y} L${tip.x} ${tip.y} L${end.x} ${end.y} z`;
    })
    .join(" ");
}

/**
 * The three flaps, each a triangle that turns on an edge of the hull. The
 * brief is cut along these very outlines, so it shows only between them.
 */
export function getFlapsFromFolds(
  folds: Readonly<FlapFolds>,
): Record<keyof FlapFolds, Flap> {
  const { lower, sides, top } = _getTrianglesFromFolds(folds);
  return {
    lower: {
      path: _getPathFromTriangles(lower),
      isOverBrief: lower[0][1].y < HULL.height,
    },
    sides: {
      path: _getPathFromTriangles(sides),
      isOverBrief: sides[0][1].x > 0,
    },
    top: { path: _getPathFromTriangles(top), isOverBrief: top[0][1].y > 0 },
  };
}

/** The free room between a triangle and a box, or less than 0 without any. */
function _getRoomBetween({
  triangle,
  box: { left, top, right, bottom },
}: Readonly<{ triangle: Triangle; box: LetterBox }>): number {
  const corners = [
    { x: left, y: top },
    { x: right, y: top },
    { x: left, y: bottom },
    { x: right, y: bottom },
  ];
  // Two such shapes are apart if they are along an edge of either of them.
  const directions = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    ...triangle.map((from, index) => {
      const to = triangle[(index + 1) % triangle.length];
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      return { x: (to.y - from.y) / length, y: (from.x - to.x) / length };
    }),
  ];
  return Math.max(
    ...directions.map((direction) => {
      const [flap, letter] = [triangle, corners].map((points) => {
        const along = points.map(({ x, y }) => {
          return x * direction.x + y * direction.y;
        });
        return { from: Math.min(...along), to: Math.max(...along) };
      });
      return Math.max(letter.from - flap.to, flap.from - letter.to);
    }),
  );
}

/**
 * Whether no flap covers any part of these letters. `outlineReach` is how far
 * a flap's outline is painted out of its edge.
 */
export function isClearOfFlaps({
  folds,
  letters,
  outlineReach,
}: Readonly<{
  folds: FlapFolds;
  letters: readonly LetterBox[];
  outlineReach: number;
}>): boolean {
  return Object.values(_getTrianglesFromFolds(folds))
    .flat()
    .every((triangle) => {
      return letters.every((box) => {
        return _getRoomBetween({ triangle, box }) >= outlineReach;
      });
    });
}
