import { propEq } from "@avandar/utils";
import { getNetworkPointFromNode } from "./getNetworkPointFromNode";
import { getReachedIntervalsFromRoad } from "./getReachedIntervalsFromRoad";
import { getTravelCostsFromInput } from "./getTravelCostsFromInput";
import { NETWORK_CUES } from "./networkCues.constants";
import { STOP } from "./networkPlaces.constants";
import type { Input } from "./TravelTimeNetworkFrontier.schema";

type Point = { x: number; y: number };

/** A stop on one frame. */
export type NetworkStop = {
  id: string;
  label: string;
  /** The least time it takes to get there. */
  cost: number;
  predecessor: string | undefined;
  point: Point;
  isStart: boolean;
  isReached: boolean;
  /** Its ring. Stops on one place have one around the other. */
  radius: number;
};

/** A road on one frame. */
export type NetworkRoad = {
  id: string;
  minutes: number;
  /** The places of its two stops in the input. */
  ends: readonly [number, number];
  from: Point;
  to: Point;
  /** The stretches that have been traveled, as shares of its length. */
  stretches: ReadonlyArray<readonly [number, number]>;
  /** Where traveling stops on the way, as shares of its length. */
  tips: readonly number[];
};

/** The whole network on one frame. */
export type NetworkState = {
  stops: NetworkStop[];
  roads: NetworkRoad[];
  /** Whether the clock has reached the budget. */
  isResult: boolean;
};

type TravelCosts = ReturnType<typeof getTravelCostsFromInput>;

function _getStops({
  costs,
  originId,
  time,
}: Readonly<{
  costs: TravelCosts;
  originId: string;
  time: number;
}>): NetworkStop[] {
  const points = costs.map(getNetworkPointFromNode);
  return costs.map(({ id, label, cost, predecessor }, index) => {
    const point = points[index];
    const numBefore = points.slice(0, index).filter(({ x, y }) => {
      return x === point.x && y === point.y;
    }).length;
    return {
      id,
      label,
      cost,
      predecessor,
      point,
      isStart: id === originId,
      isReached: time >= cost,
      radius: STOP.radius + numBefore * STOP.ringStep,
    };
  });
}

function _getRoad({
  road: { id, minutes, fromId, toId },
  stops,
  time,
}: Readonly<{
  road: Input["roads"][number];
  stops: readonly NetworkStop[];
  time: number;
}>): NetworkRoad {
  const [first, second] = [fromId, toId].map((nodeId) => {
    return stops.findIndex(propEq("id", nodeId));
  });
  const stretches = getReachedIntervalsFromRoad({
    time,
    firstCost: stops[first].cost,
    secondCost: stops[second].cost,
    minutes,
  });
  const tips = stretches.flat().filter((tip) => {
    return tip > 0 && tip < 1;
  });
  return {
    id,
    minutes,
    ends: [first, second],
    from: stops[first].point,
    to: stops[second].point,
    stretches,
    tips,
  };
}

/**
 * The network on a frame. One clock runs evenly from none to the budget, and
 * the roads, the signs of the stops and the list all read it from here. A stop
 * is reached as soon as the clock is at its time, also at the very end.
 */
export function getNetworkStateFromInput({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): NetworkState {
  const { clock, clockWhole, result } = NETWORK_CUES;
  const passed = (frame - clock) / (clockWhole - clock);
  const time = input.budgetMinutes * Math.min(1, Math.max(0, passed));
  const costs = getTravelCostsFromInput(input);
  const stops = _getStops({ costs, originId: input.originId, time });
  const roads = input.roads.map((road) => {
    return _getRoad({ road, stops, time });
  });
  return { stops, roads, isResult: frame >= result };
}
