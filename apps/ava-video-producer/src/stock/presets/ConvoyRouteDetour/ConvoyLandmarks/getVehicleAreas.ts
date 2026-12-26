import { prop } from "@avandar/utils";
import { getConvoyWays } from "../getConvoyWays";
import { CONVOY_VEHICLE, getPosedPoint } from "../getPosedPoint";
import type { ConvoyPath } from "../convoyPathHelpers";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { Area } from "./mapAreaHelpers";

/** Half a line and what a hand-drawn one strays, at most. */
const LINE_REACH = 3.5;

/** What a vehicle takes up of the map on its journey. */
type VehicleAreas = {
  /** 1 to arrive facing right and -1 to arrive facing left. */
  facing: number;
  /** Where it starts, waits and parks, in this order. */
  stops: Area[];
  /** Its whole way. */
  passed: Area[];
};

function _getNegative(value: number): number {
  return -value;
}

/** The area a vehicle takes up at one point of its way. */
function _getVehicleArea({
  path,
  distance,
  vehicle,
}: Readonly<{
  path: ConvoyPath;
  distance: number;
  vehicle: Input["vehicle"];
}>): Area {
  const { outlines, wheels, axleY, wheelRadius } = CONVOY_VEHICLE;
  const { x, y } = path.getPoint(distance);
  const pose = path.getPose(distance);
  const corners = outlines[vehicle].flat().map(([left, top]) => {
    return { ...getPosedPoint({ x: left, y: top, pose }), reach: 0 };
  });
  const rims = wheels.map((wheel) => {
    const center = getPosedPoint({ x: wheel, y: axleY, pose });
    return { ...center, reach: wheelRadius };
  });
  const parts = [...corners, ...rims];
  const xs = parts.map(prop("x"));
  const ys = parts.map(prop("y"));
  const reaches = parts.map(prop("reach"));
  const getMost = (values: readonly number[]) => {
    return (
      LINE_REACH +
      Math.max(
        ...values.map((value, index) => {
          return value + reaches[index];
        }),
      )
    );
  };
  return {
    left: x - getMost(xs.map(_getNegative)),
    top: y - getMost(ys.map(_getNegative)),
    right: x + getMost(xs),
    bottom: y + getMost(ys),
  };
}

/** The areas a vehicle passes on one stretch of its way. */
function _getPassedAreas({
  path,
  length,
  vehicle,
}: Readonly<{
  path: ConvoyPath;
  length: number;
  vehicle: Input["vehicle"];
}>): Area[] {
  const steps = Math.ceil(length / 4);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const distance = steps === 0 ? 0 : (step / steps) * length;
    return _getVehicleArea({ path, distance, vehicle });
  });
}

/**
 * Where the vehicle passes, and where it stands still. Read by
 * `getLandmarkPlaces`.
 */
export function getVehicleAreas(input: Input): VehicleAreas {
  const { approach, junctionAt, stopAt, detour } = getConvoyWays(input);
  const { vehicle } = input;
  return {
    facing: detour.getPose(detour.length).facing,
    stops: [
      _getVehicleArea({ path: approach, distance: 0, vehicle }),
      _getVehicleArea({ path: approach, distance: stopAt, vehicle }),
      _getVehicleArea({ path: detour, distance: detour.length, vehicle }),
    ],
    passed: [
      ..._getPassedAreas({
        path: approach,
        length: Math.max(junctionAt, stopAt),
        vehicle,
      }),
      ..._getPassedAreas({ path: detour, length: detour.length, vehicle }),
    ],
  };
}
