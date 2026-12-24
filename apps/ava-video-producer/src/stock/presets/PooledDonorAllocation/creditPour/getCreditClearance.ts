import { CREDIT } from "../fundingStage.constants";
import type { Point } from "../fundingRoute/fundingRoute";

/** The outline of a credit, which stands out over its edge by half. */
const LINE = 1.5;
/** The box of the tag under a credit, from the middle of the credit. */
const TAG = { reach: 7, top: 8, bottom: CREDIT.depth };

/** How far the tag of one credit is from the body of another one. */
function _getTagClearance({
  x,
  y,
}: Readonly<{ x: number; y: number }>): number {
  const aside = Math.max(0, Math.abs(x) - TAG.reach);
  const below = Math.max(0, y - TAG.bottom, TAG.top - y);
  return Math.hypot(aside, below) - CREDIT.radius - LINE / 2;
}

/** How far two credits are apart. Less than 0 where one covers the other. */
export function getCreditClearance(
  first: Readonly<Point>,
  second: Readonly<Point>,
): number {
  const [x, y] = [second.x - first.x, second.y - first.y];
  return Math.min(
    Math.hypot(x, y) - 2 * CREDIT.radius - LINE,
    _getTagClearance({ x, y }),
    _getTagClearance({ x: -x, y: -y }),
  );
}
