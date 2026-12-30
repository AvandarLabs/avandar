import { CARRIER_REACH, PARCEL } from "./cargoStage.constants";
import type { Input } from "./AidCargoModeHandoff.schema";

/** Where the middle of one carrier's deck is. */
export type CarrierPlace = {
  /** Until its load is complete. */
  park: number;
  /** From the end of its drive on. The first carrier never drives. */
  stop: number;
};

/** The places that stay the same for the whole clip. */
export type CargoLayout = {
  carriers: CarrierPlace[];
  /** From the middle of a deck to the middle of each parcel on it. */
  slots: number[];
};

/** Where the front of the last carrier stops, clear of who waits there. */
const LAST_FRONT = 876;
/** Between a carrier and the next one, at their closest. */
const GAP = 16;
/** How far a carrier drives before it meets another one. */
const SHORT_DRIVE = 54;
/** The back of the first of two carriers. */
const FIRST_BACK = 44;
/** From the first deck to the second one, with only two carriers. */
const TWO_CARRIER_CROSSING = 270;

type Carriers = Input["carriers"];

/** Two carriers have the road to themselves, so the second one drives far. */
function _getTwoPlaces([first, last]: Readonly<Carriers>): CarrierPlace[] {
  const start = FIRST_BACK + CARRIER_REACH[first.mode].left;
  const stop = LAST_FRONT - CARRIER_REACH[last.mode].right;
  return [
    { park: start, stop: start },
    { park: start + TWO_CARRIER_CROSSING, stop },
  ];
}

/** Three carriers share it, packed from the last stop back to the first. */
function _getPackedPlaces(carriers: Readonly<Carriers>): CarrierPlace[] {
  return carriers.reduceRight<{ front: number; places: CarrierPlace[] }>(
    ({ front, places }, { mode }, index) => {
      const { left, right } = CARRIER_REACH[mode];
      const stop = front - right;
      const park = index === 0 ? stop : stop - SHORT_DRIVE;
      return {
        front: park - left - GAP,
        places: [{ park, stop }, ...places],
      };
    },
    { front: LAST_FRONT, places: [] },
  ).places;
}

/**
 * Where each carrier parks and stops and where each parcel stands on a deck,
 * for `getCargoSceneFromFrame`. No carrier reaches another one on its drive,
 * and the last one stops short of whoever receives the load.
 */
export function getCargoLayoutFromInput({
  carriers,
  parcels,
}: Readonly<Pick<Input, "carriers" | "parcels">>): CargoLayout {
  return {
    carriers:
      carriers.length === 2
        ? _getTwoPlaces(carriers)
        : _getPackedPlaces(carriers),
    slots: parcels.map((_, index) => {
      return (index - (parcels.length - 1) / 2) * PARCEL.pitch;
    }),
  };
}
