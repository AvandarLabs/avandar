import { cacheByContent } from "../../caching/cacheByContent/cacheByContent";
import { getClearLabelPlaces } from "../../geography/getClearLabelPlaces/getClearLabelPlaces";
import {
  getNetworkStateFromInput,
  type NetworkState,
} from "./getNetworkStateFromInput";
import { getTickFromTip } from "./getTickFromTip";
import { LABEL_AREA, NUMBER_BOX, STOP } from "./networkPlaces.constants";
import {
  getRoadLabelBox,
  getRoadLabelPlaces,
  type NetworkGround,
  type RoadLabelPlace,
} from "./roadLabelPlaceHelpers";
import type { Input } from "./TravelTimeNetworkFrontier.schema";

/** Where everything that is written on the network stands. */
export type NetworkLabelPlaces = {
  /** One for every road, or none for all when costs are off. */
  roads: RoadLabelPlace[];
  /** One for every stop. */
  stops: Array<{ x: number; y: number }>;
};

/** A frame on which the whole result stands. */
const RESULT_FRAME = 150;
const STOP_REACHES = Array.from({ length: 24 }, (_, step) => {
  return 18 + step * 3;
});
/** The start has a second ring. */
const START_RING = STOP.radius + STOP.ringStep;

/** Everything that is drawn at some time and has to stay free. */
function _getGround({ stops, roads }: NetworkState): NetworkGround {
  return {
    marks: stops.map(({ point, radius, isStart }) => {
      const ring = isStart ? Math.max(radius, START_RING) : radius;
      return { ...point, radius: ring + STOP.gap };
    }),
    lines: roads.flatMap((road) => {
      const ticks = road.tips.map((tip) => {
        return getTickFromTip({ road, tip });
      });
      return [[road.from, road.to] as const, ...ticks];
    }),
    area: LABEL_AREA,
  };
}

function _getNetworkLabelPlaces(input: Input): NetworkLabelPlaces {
  const state = getNetworkStateFromInput({ input, frame: RESULT_FRAME });
  const ground = _getGround(state);
  const { stops } = state;
  const roads = input.showCosts ? state.roads : [];
  const roadPlaces = getRoadLabelPlaces({ roads, ground });
  const stopPlaces = getClearLabelPlaces({
    ...ground,
    boxes: roadPlaces.map((place, index) => {
      return getRoadLabelBox({ place, minutes: roads[index].minutes });
    }),
    reaches: STOP_REACHES,
    labels: stops.map(({ point }) => {
      return { ...point, ...NUMBER_BOX };
    }),
  });
  return {
    roads: roadPlaces,
    stops: stopPlaces.map(({ x, y }) => {
      return { x, y };
    }),
  };
}

/**
 * Where the costs of the roads and the numbers of the stops stand. They keep
 * clear of all roads, stops and end ticks, and stay there for the whole
 * graphic.
 */
export const getNetworkLabelPlaces: (input: Input) => NetworkLabelPlaces =
  cacheByContent(_getNetworkLabelPlaces);
