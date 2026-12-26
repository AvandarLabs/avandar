import { prop } from "@avandar/utils";
import { getOutcomeFromRow, type Outcome } from "./getOutcomeFromRow";
import {
  getTrayOrderFromOutcomes,
  getTraySeatsFromOutcomes,
  type Reason,
} from "./getTrayPlaces";
import { getLeaderLanes, getLeaderLine } from "./mapPlaces/getLeaderLanes";
import { getMapRoute } from "./mapPlaces/getMapRoute";
import { getClosestSeat, getMapSeats } from "./mapPlaces/getMapSeats";
import { TRIAGE_CUES } from "./triageCues.constants";
import { CORRIDOR_Y, GUTTER, KEY, MAP, ROWS } from "./triagePlaces.constants";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { Line, PlaceOnMap, Point } from "./mapPlaces/mapPlaces.types";

type Row = Input["rows"][number];

/** What a row that can be mapped has besides its key. */
type PointOfRow = {
  point: Point;
  /** From the point to its row, where there is room for a line. */
  leader: Line | undefined;
  /** The end of the short line from the point to the key beside it. */
  closestKey: Point;
};

/** One row, where it ends and when. Nothing here depends on the frame. */
export type RowPlan = Row & {
  index: number;
  outcome: Outcome;
  /** The values that decide the outcome. */
  decidedBy: Array<"latitude" | "longitude">;
  /** The first row at the same place on the map, or the row itself. */
  representativeIndex: number;
  lightsAt: number;
  /** Its key leaves on this frame, or later if others are in its way. */
  leavesAt: number;
  landsAt: number;
  /** The way of its key, which ends in its seat. */
  route: Line;
  onMap: PointOfRow | undefined;
};

/** The whole story of an input. */
export type TriageLayout = { rows: RowPlan[]; trays: Reason[] };

function _getPointFromRow({ latitude, longitude }: Row): Point {
  return {
    x: MAP.x + ((Number(longitude) + 180) / 360) * MAP.width,
    y: MAP.y + ((90 - Number(latitude)) / 180) * MAP.height,
  };
}

/** The places that plotted rows name, in the order of their first rows. */
function _getPlaces({
  rows,
  outcomes,
}: Readonly<{
  rows: Input["rows"];
  outcomes: readonly Outcome[];
}>): PlaceOnMap[] {
  const plotted = rows.flatMap((row, index) => {
    return outcomes[index] === "plotted" ? [{ row, index }] : [];
  });
  return plotted.flatMap(({ row, index }) => {
    const shared = plotted.filter((other) => {
      return (
        other.row.latitude === row.latitude &&
        other.row.longitude === row.longitude
      );
    });
    const indices = shared.map(prop("index"));
    return indices[0] === index
      ? [{ point: _getPointFromRow(row), rows: indices }]
      : [];
  });
}

type SeatOnMap = PointOfRow & { seat: Point; first: number };

/** What each plotted row gets on the map, by its place in the input. */
function _getSeatsOnMap(
  places: readonly PlaceOnMap[],
): ReadonlyMap<number, SeatOnMap> {
  const lanes = getLeaderLanes(places);
  const leaders = places.map(({ point, rows }, place) => {
    const laneX = lanes[place];
    return rows.map((row) => {
      return laneX === undefined
        ? undefined
        : getLeaderLine({ point, laneX, row });
    });
  });
  const seats = getMapSeats({
    places,
    leaders: leaders.flat().filter((line) => {
      return line !== undefined;
    }),
  });
  return new Map(
    places.flatMap(({ point, rows }, place) => {
      const closestKey = getClosestSeat({ point, seats: seats[place] });
      return rows.map((row, position) => {
        return [
          row,
          {
            point,
            closestKey,
            leader: leaders[place][position],
            seat: seats[place][position],
            first: rows[0],
          },
        ] as const;
      });
    }),
  );
}

/** The way of a key into its tray, under the numbers of the map. */
function _getTrayRoute({
  row,
  seat,
}: Readonly<{ row: number; seat: Point }>): Line {
  const y = ROWS.y + row * ROWS.pitch;
  return [
    { x: KEY.x, y },
    { x: GUTTER.keys, y },
    { x: GUTTER.keys, y: CORRIDOR_Y },
    { x: seat.x, y: CORRIDOR_Y },
    seat,
  ];
}

/**
 * Sorts every row to the map or to a tray and plans the way of its key. Every
 * part of the graphic reads its places and frames from here, so that a key,
 * its tally and its point can only change together.
 */
export function getTriageLayoutFromInput({
  rows,
}: Readonly<Pick<Input, "rows">>): TriageLayout {
  const results = rows.map(getOutcomeFromRow);
  const outcomes = results.map(({ outcome }) => {
    return outcome;
  });
  const traySeats = getTraySeatsFromOutcomes(outcomes);
  const seatsOnMap = _getSeatsOnMap(_getPlaces({ rows, outcomes }));
  const landedBefore = (index: number) => {
    const earlier = [...seatsOnMap].filter(([row]) => {
      return row < index;
    });
    return {
      keys: earlier.map(([, { seat }]) => {
        return seat;
      }),
      points: earlier.map(([, { point }]) => {
        return point;
      }),
    };
  };
  const plans = rows.map((row, index): RowPlan => {
    const seatOnMap = seatsOnMap.get(index);
    const seat = seatOnMap?.seat ?? traySeats[index]!;
    const wait = index * TRIAGE_CUES.step;
    return {
      ...row,
      ...results[index],
      index,
      representativeIndex: seatOnMap?.first ?? index,
      lightsAt: TRIAGE_CUES.lights + wait,
      leavesAt: TRIAGE_CUES.leaves + wait,
      landsAt: TRIAGE_CUES.lands + wait,
      route: seatOnMap
        ? getMapRoute({ row: index, seat, landed: landedBefore(index) })
        : _getTrayRoute({ row: index, seat }),
      onMap: seatOnMap,
    };
  });
  return { rows: plans, trays: getTrayOrderFromOutcomes(outcomes) };
}
