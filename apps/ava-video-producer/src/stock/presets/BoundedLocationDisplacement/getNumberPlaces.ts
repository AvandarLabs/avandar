import {
  getClearLabelPlaces,
  type ClearLabelOptions,
} from "../../geography/getClearLabelPlaces/getClearLabelPlaces";
import { MAP_FRAME, NUMBER_BOX, SIGN } from "./displacementPlaces.constants";
import type { DisplacementMap } from "./getMapPoint";

type Point = { x: number; y: number };

const REACHES = Array.from({ length: 24 }, (_, step) => {
  return 18 + step * 3;
});
/** What stays free along the frame. */
const FRAME_GAP = 4;

/**
 * Where the numbers of the places on one map stand. They only depend on what
 * that map shows, and they never move.
 */
export function getNumberPlaces({
  map,
  points,
  marks,
  lines = [],
}: Readonly<{
  map: DisplacementMap;
  /** The point that each number belongs to. */
  points: readonly Point[];
  /** All signs on the map, with their size. */
  marks: ClearLabelOptions["marks"];
  lines?: ClearLabelOptions["lines"];
}>): Point[] {
  const left = map === "local" ? MAP_FRAME.localX : MAP_FRAME.displayX;
  return getClearLabelPlaces({
    labels: points.map(({ x, y }) => {
      return { x, y, ...NUMBER_BOX };
    }),
    marks: marks.map(({ x, y, radius }) => {
      return { x, y, radius: radius + SIGN.gap };
    }),
    lines,
    boxes: [],
    area: {
      left: left + FRAME_GAP,
      top: MAP_FRAME.y + FRAME_GAP,
      right: left + MAP_FRAME.size - FRAME_GAP,
      bottom: MAP_FRAME.y + MAP_FRAME.size - FRAME_GAP,
    },
    reaches: REACHES,
  }).map(({ x, y }) => {
    return { x, y };
  });
}
