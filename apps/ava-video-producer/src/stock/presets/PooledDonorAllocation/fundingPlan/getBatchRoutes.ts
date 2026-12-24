import { prop } from "@avandar/utils";
import {
  makeFundingRoute,
  type FundingRoute,
  type Point,
} from "../fundingRoute/fundingRoute";
import { BRACKET } from "../fundingStage.constants";
import type { CreditSeat } from "./getCreditSeatsFromInput";

/** How far the bracket cuts the corners of its way. */
const CORNER = 6;

/** One batch, and the way of the lower right corner of its bracket. */
export type BatchRoute = {
  requestId: string;
  width: number;
  /** From the bar up to the ends of the arms. */
  height: number;
  /** Where the bracket holds the batch in the pool, and where it lets go. */
  pickup: Point;
  drop: Point;
  carry: FundingRoute;
};

/**
 * The lower right corner of a bracket around some credits, where the
 * coordinator holds it.
 */
export function getBracketCorner(places: readonly Point[]): Point {
  return {
    x: Math.max(...places.map(prop("x"))) + BRACKET.side,
    y: Math.max(...places.map(prop("y"))) + BRACKET.foot,
  };
}

/** A way that goes along between the pool and the envelopes. */
export function getLevelRoute({
  from,
  to,
}: Readonly<{ from: Point; to: Point }>): FundingRoute {
  return makeFundingRoute({
    radius: CORNER,
    through: [
      from,
      { x: from.x, y: BRACKET.levelY },
      { x: to.x, y: BRACKET.levelY },
      to,
    ],
  });
}

/** The way of each batch from the pool to its envelope, in their order. */
export function getBatchRoutes({
  seats,
  requestIds,
}: Readonly<{
  seats: readonly CreditSeat[];
  /** The requests that credits go to. */
  requestIds: readonly string[];
}>): BatchRoute[] {
  return requestIds.map((requestId) => {
    const own = seats.filter(({ identity }) => {
      return identity.requestId === requestId;
    });
    const cells = own.map(prop("cell"));
    const landings = own.flatMap(({ landing }) => {
      return landing ?? [];
    });
    const [pickup, drop] = [cells, landings].map(getBracketCorner);
    const left = Math.min(...cells.map(prop("x"))) - BRACKET.side;
    const top = Math.min(...cells.map(prop("y"))) - BRACKET.arm;
    return {
      ...{ requestId, pickup, drop },
      width: pickup.x - left,
      height: pickup.y - top,
      carry: getLevelRoute({ from: pickup, to: drop }),
    };
  });
}
