import type { Input } from "./AidCargoModeHandoff.schema";

/** A way of transport, as an author picks it. */
export type CarrierMode = Input["carriers"][number]["mode"];

/** The line that wheels, feet and the cart stand on. */
export const GROUND_Y = 380;
/** The middle of a carrier. Its deck and its wheels are drawn around it. */
export const CARRIER_Y = 335;

/** The parcels as they stand next to each other on any deck. */
export const PARCEL = {
  /** Of the box, both ways. */
  size: 36,
  /** From the middle of one to the middle of the next one. */
  pitch: 46,
};

/** Where the middle of a parcel is on its way from deck to deck. */
export const PARCEL_Y = {
  /** On a carrier. */
  seated: 300,
  /** Hanging from the hoist. */
  lifted: 232,
  /** On the cart while it rolls. */
  onCart: 344,
};

/** From the middle of a parcel to the line it stands on. */
export const DECK_DROP = 20;

/** The rail the hoist runs along. */
export const RAIL_Y = 172;

/**
 * How far each carrier reaches from the middle of its deck, lines not
 * included. The deck itself has room for four parcels between a cabin or a
 * cab and the other end.
 */
export const CARRIER_REACH: Record<
  CarrierMode,
  { left: number; right: number }
> = {
  boat: { left: 136, right: 104 },
  truck: { left: 97, right: 138 },
  "cargo-bike": { left: 97, right: 142 },
};
