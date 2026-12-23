import { Motion } from "../../../motion";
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

/** The envelope's place on the canvas along one shallow arc. */
export function getEnvelopeOffsetFromTravel(travel: number): {
  x: number;
  y: number;
} {
  const lift = travel === 1 ? 0 : ROUTE.lift * Math.sin(travel * Math.PI);
  return {
    x: Motion.mix({ t: travel, from: ROUTE.fromX, to: ROUTE.toX }),
    y: ROUTE.y - lift,
  };
}

/** Where the tip of each flap is, in the envelope's own coordinates. */
type FlapTips = {
  /** How far down the lower flap's tip is. */
  lowerY: number;
  /** How far across the left flap's tip is. The right one mirrors it. */
  leftX: number;
  /** How far down the top flap's tip is. */
  topY: number;
};

function _getTipsFromFolds({
  lower,
  sides,
  top,
}: Readonly<FlapFolds>): FlapTips {
  return {
    lowerY: Motion.mix({ t: lower, from: 350, to: 134 }),
    leftX: Motion.mix({ t: sides, from: -36, to: 268 }),
    topY: Motion.mix({ t: top, from: -84, to: 134 }),
  };
}

/** One flap's outline, and whether it is folded in over the brief. */
export type Flap = { path: string; isOverBrief: boolean };

/**
 * The three flaps, each a triangle that turns on an edge of the hull. The
 * brief is cut along these very outlines, so it shows only between them.
 */
export function getFlapsFromFolds(
  folds: Readonly<FlapFolds>,
): Record<keyof FlapFolds, Flap> {
  const { width, height } = HULL;
  const { lowerY, leftX, topY } = _getTipsFromFolds(folds);
  const rightX = width - leftX;
  return {
    lower: {
      path: `M0 ${height} L268 ${lowerY} L${width} ${height} z`,
      isOverBrief: lowerY < height,
    },
    sides: {
      path: `M0 0 L${leftX} 133 L0 ${height} z M${width} 0 L${rightX} 133 L${width} ${height} z`,
      isOverBrief: leftX > 0,
    },
    top: {
      path: `M0 0 L268 ${topY} L${width} 0 z`,
      isOverBrief: topY > 0,
    },
  };
}

/**
 * Whether no flap covers a column of text, whatever the length of its lines.
 * The left flap is the one that reaches furthest into it, as each line starts
 * at its left edge and the right flap mirrors the left one.
 */
export function isClearOfFlaps({
  folds,
  column: { left, top, bottom },
}: Readonly<{
  folds: FlapFolds;
  column: { left: number; top: number; bottom: number };
}>): boolean {
  const { lowerY, leftX, topY } = _getTipsFromFolds(folds);
  const half = HULL.height / 2;
  // The flap is widest at the height of its tip, so that is where to look.
  const widestY = Math.min(bottom, Math.max(top, half));
  const reach = leftX * (1 - Math.abs(widestY - half) / half);
  return reach <= left && topY <= top && lowerY >= bottom;
}
