import { getBoxPlace } from "./boxPlaceHelpers";
import { getTokenPlace } from "./tokenPlan/getTokenPlace";
import type { Input } from "../SpatialGridBinning.schema";
import type { BoxPlace } from "./boxPlaceHelpers";
import type { TokenPlace } from "./tokenPlan/getTokenPlace";
import type { PlannedToken } from "./tokenPlan/plannedTokenHelpers";
import { propEq } from "@avandar/utils";

/** One point on one frame. */
export type GridPoint = {
  id: string;
  index: number;
  /** The box it falls in. */
  cell: number;
  /** Its true place in the plot. */
  source: { x: number; y: number };
  /** Where its token is. */
  x: number;
  y: number;
  state: TokenPlace["state"];
};

/** One box on one frame. */
export type GridBox = {
  cell: number;
  column: number;
  row: number;
  place: BoxPlace;
  /** All points that fall in it, in the order of the input. */
  members: GridPoint[];
  /** Those that have landed. */
  arrived: GridPoint[];
  /** What it says: nothing before its first landing, 0 only at the end. */
  numArrived: number | undefined;
};

/** Everything that is counted on one frame. */
export type GridScene = {
  points: GridPoint[];
  boxes: GridBox[];
  /** All records that have landed, or nothing before the first one. */
  numAssigned: number | undefined;
};

/**
 * Each point in the one box it falls in. Tokens, counts, shades and the sum
 * all read which points have landed from here, so they change together.
 */
export function makeGridSceneFromInputAndFrame({
  input: { grid, points: supplied },
  frame,
  plan,
}: Readonly<{
  input: Input;
  frame: number;
  /** The way of every point, in the order of the input. */
  plan: readonly PlannedToken[];
}>): GridScene {
  const points = supplied.map(({ id }, index) => {
    const token = plan[index];
    const { cell, source } = token;
    return {
      ...{ id, index, cell, source },
      ...getTokenPlace({ token, frame }),
    };
  });
  const landed = points.filter(propEq("state", "counted"));
  const isComplete = landed.length === points.length;
  const numBoxes = grid.columns * grid.rows;
  return {
    points,
    numAssigned: landed.length === 0 ? undefined : landed.length,
    boxes: Array.from({ length: numBoxes }, (_, cell) => {
      const isMember = (point: GridPoint): boolean => {
        return point.cell === cell;
      };
      const arrived = landed.filter(isMember);
      return {
        ...{ cell, arrived },
        column: cell % grid.columns,
        row: Math.floor(cell / grid.columns),
        place: getBoxPlace({ cell, grid }),
        members: points.filter(isMember),
        numArrived:
          arrived.length > 0 || isComplete ? arrived.length : undefined,
      };
    }),
  };
}
