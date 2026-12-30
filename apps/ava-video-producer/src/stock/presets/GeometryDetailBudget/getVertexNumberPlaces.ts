import { getClearLabelPlaces } from "../../geography/getClearLabelPlaces/getClearLabelPlaces";
import { NUMBER_AREA, NUMBER_BOX, VERTEX } from "./detailPlaces.constants";

type Point = { x: number; y: number };

/** Where the number of a point stands. */
export type VertexNumberPlace = Point & {
  /** Whether it stands so far away that a line has to lead to it. */
  hasLeader: boolean;
};

/** What stays free around a point: its ring and half the ring's line. */
const POINT_GAP = VERTEX.ring + 2;
/** The distances that are tried, from the closest on. */
const REACHES = Array.from({ length: 40 }, (_, step) => {
  return 19 + step * 3;
});
/** From here on a number needs a line to its point. */
const LEADER_REACH = 30;

/**
 * A place for the number of every point, close to it and clear of the points,
 * the other numbers and all lines that are drawn at some time. The numbers
 * never move, so they are clear of a chord before it is drawn. Points on one
 * place get a number each.
 */
export function getVertexNumberPlaces({
  points,
  lines,
}: Readonly<{
  points: readonly Point[];
  lines: ReadonlyArray<readonly [Point, Point]>;
}>): VertexNumberPlace[] {
  return getClearLabelPlaces({
    labels: points.map((point) => {
      return { ...point, ...NUMBER_BOX };
    }),
    marks: points.map((point) => {
      return { ...point, radius: POINT_GAP };
    }),
    lines,
    boxes: [],
    area: NUMBER_AREA,
    reaches: REACHES,
    leaderReach: LEADER_REACH,
  }).map(({ x, y, reach }) => {
    return { x, y, hasLeader: reach > LEADER_REACH };
  });
}
