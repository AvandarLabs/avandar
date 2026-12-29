import {
  makeFundingRoute,
  type FundingRoute,
  type Point,
} from "../fundingRouteHelpers";
import { CREDIT, POOL, TRAY } from "../fundingStage.constants";
import type { CreditSeat } from "../fundingPlan/getCreditSeatsFromInput";
import type { DonorColumn } from "../fundingPlan/getDonorColumnsFromInput";
import { propGte } from "@avandar/utils";

/** How far down a credit is painted, from its middle. */
export type CreditDepths = {
  /** Down to the ends of its tag. */
  tagged: number;
  /** Down to its outline, for one without a tag. */
  plain: number;
};

/** How far the corners of a credit's way are rounded. */
const CORNER = 10;

/** Where a credit with a tag is over the opening before it drops in. */
const OVER_Y = POOL.top - CREDIT.depth - CORNER;

/** Where a credit stands on a tray that is level at 0 and tipped at 1. */
export function getPlaceOnTray({
  column: { handX, side, length },
  slot,
  tip,
}: Readonly<{
  column: DonorColumn;
  /** Its place from the end of the tray that the credits leave from. */
  slot: number;
  tip: number;
}>): Point {
  const along = length - TRAY.start - CREDIT.pitch * slot;
  const angle = tip * TRAY.tipped;
  return {
    x: handX + side * along * Math.cos(angle),
    y: TRAY.creditY + along * Math.sin(angle),
  };
}

/** The way of one credit into the pool. */
export type PourRoute = {
  route: FundingRoute;
  /** The share of the way after which the credit is in the pool. */
  contact: number;
};

/**
 * The way of a credit down its tray, through the opening of the pool, along
 * over the credits that lie there, and down to its own place.
 */
export function getPourRouteFromSeat({
  column,
  slot,
  seat: { identity, cell },
  depths: { tagged, plain },
}: Readonly<{
  column: DonorColumn;
  slot: number;
  seat: CreditSeat;
  depths: CreditDepths;
}>): PourRoute {
  const { handX, side, length, portX } = column;
  const hasTag = identity.donor.earmarkedRequestId !== null;
  const contactY = POOL.top - (hasTag ? tagged : plain);
  const route = makeFundingRoute({
    radius: CORNER,
    through: [
      getPlaceOnTray({ column, slot, tip: 1 }),
      {
        x: handX + side * length * Math.cos(TRAY.tipped),
        y: TRAY.creditY + length * Math.sin(TRAY.tipped),
      },
      { x: portX, y: OVER_Y },
      { x: portX, y: POOL.laneY },
      { x: cell.x, y: POOL.laneY },
      cell,
    ],
  });
  const { points, distances } = route;
  const indexInside = points.findIndex(propGte("y", contactY));
  const indexAbove = indexInside - 1;
  const [above, below] = [points[indexAbove], points[indexInside]];
  const share = (contactY - above.y) / (below.y - above.y);
  const step = distances[indexInside] - distances[indexAbove];
  const distance = distances[indexAbove] + share * step;
  return { route, contact: distance / route.length };
}
