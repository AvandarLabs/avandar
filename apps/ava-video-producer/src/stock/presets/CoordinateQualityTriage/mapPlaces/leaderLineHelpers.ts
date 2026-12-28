import { propEq } from "@avandar/utils";
import { GUTTER, KEY, ROWS } from "../triagePlaces.constants";
import { getGapBetweenLines, getGapToLine } from "./lineGapHelpers";
import type { Line, PlaceOnMap, Point } from "./mapPlaces.types";

/** What a leader leaves free around the points of other places. */
const POINT_GAP = 10;
/** What it leaves free to the leader of another place. */
const LINE_GAP = 5;

type Lane = { place: PlaceOnMap; x: number };

/**
 * The line that joins a point on the map to one row: out of the map at the
 * point's height, along a lane of the gutter, and in at the row's own height.
 */
export function getLeaderLine({
  point,
  laneX,
  row,
}: Readonly<{ point: Point; laneX: number; row: number }>): Line {
  const y = ROWS.y + row * ROWS.pitch;
  return [point, { x: laneX, y: point.y }, { x: laneX, y }, { x: KEY.left, y }];
}

function _getLines({ place: { point, rows }, x }: Lane): Line[] {
  return rows.map((row) => {
    return getLeaderLine({ point, laneX: x, row });
  });
}

function _isLaneFree({
  lane,
  places,
  taken,
}: Readonly<{
  lane: Lane;
  places: readonly PlaceOnMap[];
  taken: readonly Lane[];
}>): boolean {
  const lines = _getLines(lane);
  const others = taken.flatMap(_getLines);
  return lines.every((line) => {
    return (
      places.every((place) => {
        return (
          place === lane.place ||
          getGapToLine({ point: place.point, line }) >= POINT_GAP
        );
      }) &&
      others.every((other) => {
        return getGapBetweenLines([line, other]) >= LINE_GAP;
      })
    );
  });
}

/**
 * The lane of the gutter that each place's leaders run along, or undefined
 * where every one would meet another leader or point. The number of the key
 * then has to do on its own. Earlier rows choose first.
 */
export function getLeaderLanes(
  places: readonly PlaceOnMap[],
): Array<number | undefined> {
  const lanes = places.reduce<readonly Lane[]>((taken, place) => {
    const free = GUTTER.leaders
      .map((x) => {
        return { place, x };
      })
      .find((lane) => {
        return _isLaneFree({ lane, places, taken });
      });
    return free ? [...taken, free] : taken;
  }, []);
  return places.map((place) => {
    return lanes.find(propEq("place", place))?.x;
  });
}
