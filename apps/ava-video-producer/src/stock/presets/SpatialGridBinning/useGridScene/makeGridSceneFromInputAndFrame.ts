import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { getRoutePointFromProgress } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import { GRID_CUES, LANDING_STEP } from "../gridCues.constants";
import { PLOT } from "../gridPlaces.constants";
import { getBoxPlace, getSeat } from "./getBoxPlace";
import { getTokenRoute } from "./getTokenRoute";
import type { Input } from "../SpatialGridBinning.schema";
import type { BoxPlace } from "./getBoxPlace";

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
  state: "waiting" | "moving" | "counted";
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
  count: number | undefined;
};

/** Everything that is counted on one frame. */
export type GridScene = {
  points: GridPoint[];
  boxes: GridBox[];
  /** All records that have landed, or nothing before the first one. */
  numAssigned: number | undefined;
};

type GridSceneOptions = Readonly<{
  input: Input;
  frame: number;
  easing: (progress: number) => number;
  /** From one departure to the next, as the theme spreads them. */
  stagger: number;
}>;

/** Between plot and boxes, where every token turns into its row. */
const ENTRY_X = 424;
/** Routes are measured in shares of the stage. */
const STAGE = { width: 960, height: 600 };
/** The cue frame itself already shows a token on its way. */
const LEAD = 0.25;

function _getCell({
  point: { x, y },
  grid: { columns, rows },
}: Readonly<{ point: Input["points"][number]; grid: Input["grid"] }>): number {
  const column = Math.min(columns - 1, Math.floor((x / 100) * columns));
  const row = Math.min(rows - 1, Math.floor((y / 100) * rows));
  return row * columns + column;
}

/** A place on the way of a token from the plot to its seat. */
function _getPlaceOnRoute({
  source,
  seat,
  laneY,
  progress,
}: Readonly<{
  source: GridPoint["source"];
  seat: { x: number; y: number };
  laneY: number;
  progress: number;
}>): { x: number; y: number } {
  const corners = [
    source,
    { x: ENTRY_X, y: laneY },
    { x: seat.x, y: laneY },
    seat,
  ];
  const { x, y } = getRoutePointFromProgress({
    points: getTokenRoute(corners).map((point) => {
      return { x: point.x / STAGE.width, y: point.y / STAGE.height };
    }),
    progress,
  });
  return { x: x * STAGE.width, y: y * STAGE.height };
}

/** The frames on which a point leaves the plot and lands in its box. */
function _getPointCues({
  index,
  numPoints,
  stagger,
}: Readonly<{ index: number; numPoints: number; stagger: number }>): {
  leaving: number;
  landing: number;
} {
  return {
    leaving: getStepCue({
      cue: GRID_CUES.leaving,
      end: GRID_CUES.lastLeaving,
      numSteps: numPoints,
      needed: 0,
      ...{ index, stagger },
    }),
    landing: GRID_CUES.landing + index * LANDING_STEP,
  };
}

function _makePoint({
  index,
  cells,
  options: { input, frame, easing, stagger },
}: Readonly<{
  index: number;
  cells: readonly number[];
  options: GridSceneOptions;
}>): GridPoint {
  const { id, x, y } = input.points[index];
  const cell = cells[index];
  const isInCell = (other: number): boolean => {
    return other === cell;
  };
  const place = getBoxPlace({ cell, grid: input.grid });
  const seat = getSeat({
    place,
    rank: cells.slice(0, index).filter(isInCell).length,
    numMembers: cells.filter(isInCell).length,
  });
  const source = {
    x: PLOT.x + x * (PLOT.size / 100),
    y: PLOT.y + y * (PLOT.size / 100),
  };
  const numPoints = cells.length;
  const { leaving, landing } = _getPointCues({ index, numPoints, stagger });
  const point = { id, index, cell, source };
  if (frame < leaving) {
    return { ...point, ...source, state: "waiting" };
  }
  if (frame >= landing) {
    return { ...point, ...seat, state: "counted" };
  }
  const progress = getSteadyProgress({
    ...{ frame, easing },
    from: leaving - LEAD,
    to: landing,
  });
  const { laneY } = place;
  const onRoute = _getPlaceOnRoute({ source, seat, laneY, progress });
  return { ...point, ...onRoute, state: "moving" };
}

/**
 * Each point in the one box it falls in. A point on an inner line belongs to
 * the higher box, and one on the outer edge to the last. Tokens, counts,
 * shades and the sum all read which points have landed from here, so they
 * change together.
 */
export function makeGridSceneFromInputAndFrame(
  options: GridSceneOptions,
): GridScene {
  const { grid, points: supplied } = options.input;
  const cells = supplied.map((point) => {
    return _getCell({ point, grid });
  });
  const points = supplied.map((_, index) => {
    return _makePoint({ index, cells, options });
  });
  const landed = points.filter(({ state }) => {
    return state === "counted";
  });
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
        count: arrived.length > 0 || isComplete ? arrived.length : undefined,
      };
    }),
  };
}
