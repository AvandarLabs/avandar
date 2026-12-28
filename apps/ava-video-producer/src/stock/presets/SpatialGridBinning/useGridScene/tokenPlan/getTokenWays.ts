import { GRID_CUES, LANDING_STEP } from "../../gridCues.constants";
import { MOST_SEATS, PLOT } from "../../gridPlaces.constants";
import { getBoxPlace, getSeat } from "../boxPlaceHelpers";
import type { RoutePoint } from "../../../../primitives/RoutePath/getRoutePointFromProgress";
import type { Input } from "../../SpatialGridBinning.schema";

/** Where one token has to go, and by when. */
export type TokenWay = {
  index: number;
  /** The box its point falls in. */
  cell: number;
  /** The true place of its point in the plot. */
  source: RoutePoint;
  seat: RoutePoint;
  /** The middle of the strip under the seats of its row. */
  laneY: number;
  /** The frame it is counted on. */
  landing: number;
  /** The frame on which another token takes the one seat of a full box. */
  replacedAt: number | undefined;
};

/** A point on an inner line belongs to the higher box, 100 to the last. */
function _getCell({
  point: { x, y },
  grid: { columns, rows },
}: Readonly<{ point: Input["points"][number]; grid: Input["grid"] }>): number {
  const column = Math.min(columns - 1, Math.floor((x / 100) * columns));
  const row = Math.min(rows - 1, Math.floor((y / 100) * rows));
  return row * columns + column;
}

function _getLanding(index: number): number {
  return GRID_CUES.landing + index * LANDING_STEP;
}

/** The way of every point, in the order of the input. */
export function getTokenWays({ points, grid }: Readonly<Input>): TokenWay[] {
  const cells = points.map((point) => {
    return _getCell({ point, grid });
  });
  return points.map(({ x, y }, index) => {
    const cell = cells[index];
    const place = getBoxPlace({ cell, grid });
    const members = cells.flatMap((other, member) => {
      return other === cell ? [member] : [];
    });
    const rank = members.indexOf(index);
    const follower = members[rank + 1];
    const isReplaced = members.length > MOST_SEATS && follower !== undefined;
    return {
      ...{ index, cell },
      source: {
        x: PLOT.x + x * (PLOT.size / 100),
        y: PLOT.y + y * (PLOT.size / 100),
      },
      seat: getSeat({ place, rank, numMembers: members.length }),
      laneY: place.laneY,
      landing: _getLanding(index),
      replacedAt: isReplaced ? _getLanding(follower) : undefined,
    };
  });
}
