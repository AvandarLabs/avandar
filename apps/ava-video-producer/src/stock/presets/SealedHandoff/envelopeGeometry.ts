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

/** One flap's outline, and whether it is folded in over the brief. */
export type Flap = { path: string; isOverBrief: boolean };

/**
 * The three flaps, each a triangle that turns on an edge of the hull. The
 * brief is cut along these very outlines, so it shows only between them.
 */
export function getFlapsFromFolds({
  lower,
  sides,
  top,
}: Readonly<FlapFolds>): Record<keyof FlapFolds, Flap> {
  const { width, height } = HULL;
  const lowerY = Motion.mix({ t: lower, from: 350, to: 134 });
  const leftX = Motion.mix({ t: sides, from: -36, to: 268 });
  const rightX = Motion.mix({ t: sides, from: 572, to: 268 });
  const topY = Motion.mix({ t: top, from: -84, to: 134 });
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
