import { getDecimalSum } from "../../../numeric/getDecimalSum/getDecimalSum";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { WaterDestination } from "./waterDestinations.constants";

/** What became of all water of the event, and how high the basin holds it. */
export type WaterBalance = {
  /** The four parts of the storm, which add up to all of it. */
  amounts: Readonly<Record<WaterDestination, number>>;
  /** What part of the storm each one is that has left the basin. */
  shares: Readonly<Record<Exclude<WaterDestination, "detained">, number>>;
  /** From left to right in the rail. The equation repeats this order. */
  order: readonly WaterDestination[];
  /** The y of the crest, where the capacity of the basin ends. */
  crestY: number;
  /** How high the held water stands over the floor at the end. */
  heldHeight: number;
};

const ORDERS = {
  left: ["overflow", "infiltration", "detained", "discharge"],
  right: ["infiltration", "detained", "discharge", "overflow"],
} as const;

/**
 * Splits the storm between its four destinations. The scene, the rail and the
 * equation all read this one result, so they cannot disagree on an amount or
 * on where the water stands.
 */
export function getWaterBalance({
  event: { incomingM3, infiltratedM3, dischargedM3 },
  detentionCapacityM3: capacity,
  overflowSide,
}: Readonly<Input>): WaterBalance {
  const { floor, height } = STORMWATER_PLACES.basin;
  const remainder = Math.max(
    0,
    getDecimalSum([incomingM3, -infiltratedM3, -dischargedM3]),
  );
  const detained = Math.min(capacity, remainder);
  // A basin larger than the storm sets the scale, so that the water in it does
  // not look as if it were full.
  const fullVolume = Math.max(incomingM3, capacity);
  const overflow = getDecimalSum([remainder, -detained]);
  return {
    amounts: {
      infiltration: infiltratedM3,
      discharge: dischargedM3,
      detained,
      overflow,
    },
    shares: {
      infiltration: infiltratedM3 / incomingM3,
      discharge: dischargedM3 / incomingM3,
      overflow: overflow / incomingM3,
    },
    order: ORDERS[overflowSide],
    crestY: floor - (capacity / fullVolume) * height,
    heldHeight: (detained / fullVolume) * height,
  };
}
