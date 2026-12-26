import {
  getClearLabelPlaces,
  type ClearLabelOptions,
  type ClearLabelPlace,
} from "../../geography/getClearLabelPlaces/getClearLabelPlaces";
import { getChipSizeFromText } from "./getChipSizeFromText";
import { CHIP, STOP } from "./networkPlaces.constants";
import type { NetworkRoad } from "./getNetworkStateFromInput";

/** What a map already shows, for a label that has to keep clear of it. */
export type NetworkGround = Pick<ClearLabelOptions, "marks" | "lines" | "area">;

type Box = ClearLabelOptions["boxes"][number];

/** What stands beside a road: its cost, or a key to its row in the list. */
export type RoadLabelPlace = {
  x: number;
  y: number;
  key: string | undefined;
};

/** A cost belongs to a road only this close to the middle of it. */
const COST_REACHES = [15, 17, 19, 21, 23, 24];
/** The places along a road where a key is tried, the middle first. */
const KEY_SHARES = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82];
const KEY_REACHES = [15, 17, 19, 21, 24, 28];
const NO_PLACE: ClearLabelPlace = { x: 0, y: 0, reach: 0, isClear: false };

type RoadLabelOptions = {
  road: NetworkRoad;
  ground: NetworkGround;
  /** The room of the labels that have their place. */
  boxes: readonly Box[];
};

function _getPointOnRoad({
  road: { from, to },
  share,
}: Readonly<{ road: NetworkRoad; share: number }>): { x: number; y: number } {
  return {
    x: from.x + share * (to.x - from.x),
    y: from.y + share * (to.y - from.y),
  };
}

function _getPlaceBesideRoad({
  road,
  ground,
  boxes,
  text,
  share,
  reaches,
}: Readonly<
  RoadLabelOptions &
    Readonly<{
      text: string;
      share: number;
      reaches: readonly number[];
    }>
>): ClearLabelPlace {
  const label = {
    ..._getPointOnRoad({ road, share }),
    ...getChipSizeFromText(text),
  };
  return getClearLabelPlaces({ ...ground, boxes, reaches, labels: [label] })[0];
}

/** Whether a label there would seem to belong to a stop. */
function _isAtStop({
  road,
  ground,
  share,
}: Pick<RoadLabelOptions, "road" | "ground"> &
  Readonly<{ share: number }>): boolean {
  const point = _getPointOnRoad({ road, share });
  return ground.marks.some(({ x, y, radius }) => {
    return Math.hypot(point.x - x, point.y - y) < radius + CHIP.halfHeight;
  });
}

function _getRoadLabelPlace({
  numKeys,
  ...options
}: Readonly<RoadLabelOptions & Readonly<{ numKeys: number }>>): RoadLabelPlace {
  const cost = _getPlaceBesideRoad({
    ...options,
    text: String(options.road.minutes),
    share: 0.5,
    reaches: COST_REACHES,
  });
  if (cost.isClear && !_isAtStop({ ...options, share: 0.5 })) {
    return { x: cost.x, y: cost.y, key: undefined };
  }
  const key = String.fromCharCode("a".charCodeAt(0) + numKeys);
  const [atStops, free] = [true, false].map((isAtStop) => {
    return KEY_SHARES.filter((share) => {
      return _isAtStop({ ...options, share }) === isAtStop;
    });
  });
  const { x, y } = [...free, ...atStops].reduce<ClearLabelPlace>(
    (best, share) => {
      return best.isClear
        ? best
        : _getPlaceBesideRoad({
            ...options,
            text: key,
            share,
            reaches: KEY_REACHES,
          });
    },
    NO_PLACE,
  );
  return { x, y, key };
}

/** The room that a cost or a key takes, with what stays free around it. */
export function getRoadLabelBox({
  place: { x, y, key },
  minutes,
}: Readonly<{ place: RoadLabelPlace; minutes: number }>): Box {
  const { halfWidth, halfHeight } = getChipSizeFromText(key ?? String(minutes));
  return {
    left: x - halfWidth - STOP.gap,
    top: y - halfHeight - STOP.gap,
    right: x + halfWidth + STOP.gap,
    bottom: y + halfHeight + STOP.gap,
  };
}

/**
 * Where the costs of the roads stand. A cost without a free place close to the
 * middle of its road gives way to a letter, which leads to it in the list.
 */
export function getRoadLabelPlaces({
  roads,
  ground,
}: Readonly<{
  roads: readonly NetworkRoad[];
  ground: NetworkGround;
}>): RoadLabelPlace[] {
  return roads.reduce<RoadLabelPlace[]>((places, road) => {
    const boxes = places.map((place, index) => {
      return getRoadLabelBox({ place, minutes: roads[index].minutes });
    });
    const numKeys = places.filter(({ key }) => {
      return key !== undefined;
    }).length;
    return [...places, _getRoadLabelPlace({ road, ground, boxes, numKeys })];
  }, []);
}
