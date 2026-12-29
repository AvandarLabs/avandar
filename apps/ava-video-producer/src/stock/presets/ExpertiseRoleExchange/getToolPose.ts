import { TOOL_BASE_Y, type Point } from "./exchangeLayout.constants";
import type { Input } from "./ExpertiseRoleExchange.schema";

/** A tool on the board: its lines, and the spot that a hand holds. */
export type ToolPose = { path: string; hold: Point };

type GetToolPoseOptions = {
  kind: Input["topics"][number]["demonstration"];
  /** The middle of the board under it. */
  middle: number;
  /** The side away from whoever shows it: 1 for the right. */
  inward: 1 | -1;
  /** How far the demonstration has come, from 0 to 1. */
  progress: number;
};

/** Half the width of either tool, which is also as high as they rise. */
const HALF_WIDTH = 30;
/** From a sheet's front edge to its back edge, seen a little from above. */
const DEPTH = { x: 9, y: 6 };
/** How far one half of the guide is folded over, in radians. */
const FOLDED = (162 / 180) * Math.PI;
/** The slant of the ruler before it lies along the board, in radians. */
const SLANTED = Math.PI / 6;
/** The ruler's height and its marks, along the ruler. */
const RULER = { height: 8, marks: [0.2, 0.4, 0.6, 0.8], markHeight: 4 };

function _getPathFromPoints(points: readonly Point[]): string {
  return points
    .map(({ x, y }, index) => {
      return `${index === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");
}

/** A sheet with a fold in the middle. Its outer half is folded over. */
function _getGuidePose({
  middle,
  inward,
  progress,
}: Readonly<GetToolPoseOptions>): ToolPose {
  const angle = FOLDED * progress;
  const fold = { x: middle, y: TOOL_BASE_Y };
  const inner = { x: middle + inward * HALF_WIDTH, y: TOOL_BASE_Y };
  const hold = {
    x: middle - inward * HALF_WIDTH * Math.cos(angle),
    y: TOOL_BASE_Y - HALF_WIDTH * Math.sin(angle),
  };
  const getBack = ({ x, y }: Point): Point => {
    return { x: x + DEPTH.x, y: y - DEPTH.y };
  };
  const halves = [inner, hold].map((edge) => {
    return _getPathFromPoints([fold, edge, getBack(edge), getBack(fold), fold]);
  });
  return { path: halves.join(" "), hold };
}

/** A ruler that turns on its inner corner until it lies on the board. */
function _getRulerPose({
  middle,
  inward,
  progress,
}: Readonly<GetToolPoseOptions>): ToolPose {
  const angle = SLANTED * (1 - progress);
  const corner = { x: middle + inward * HALF_WIDTH, y: TOOL_BASE_Y };
  /** A spot by its share of the length and its height over the lower edge. */
  const getSpot = ({ x: along, y: height }: Point): Point => {
    const length = along * 2 * HALF_WIDTH;
    return {
      x:
        corner.x -
        inward * (length * Math.cos(angle) + height * Math.sin(angle)),
      y: corner.y - length * Math.sin(angle) - height * Math.cos(angle),
    };
  };
  const outline = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: RULER.height },
    { x: 0, y: RULER.height },
    { x: 0, y: 0 },
  ];
  const marks = RULER.marks.map((along) => {
    return [
      { x: along, y: RULER.height },
      { x: along, y: RULER.height - RULER.markHeight },
    ];
  });
  return {
    path: [outline, ...marks]
      .map((spots) => {
        return _getPathFromPoints(spots.map(getSpot));
      })
      .join(" "),
    hold: getSpot({ x: 1, y: 0 }),
  };
}

/** One of the two tools of about the same size, part of the way through. */
export function getToolPose(options: Readonly<GetToolPoseOptions>): ToolPose {
  return options.kind === "fold-guide"
    ? _getGuidePose(options)
    : _getRulerPose(options);
}
