import {
  getSidedX,
  STORMWATER_PLACES,
  type OverflowSide,
} from "../stormwaterPlaces.constants";
import type { WaterDestination } from "../WaterBalance/waterDestinations.constants";

/** Where water that has left the basin gathers. */
export type DestinationSlot = {
  /** The end at which the water arrives. */
  startX: number;
  /** The way the slot fills: 1 to the right and -1 to the left. */
  direction: 1 | -1;
  /** The place of its key, just before the start and above the line. */
  key: { x: number; y: number };
};

/** How far each key stands above the top of its slot. */
const KEY_RISE = 10;
/**
 * Where each slot starts, and how far before that its key stands. The excess
 * falls between its key and its slot, so that neither one covers its front.
 */
const PLACES = {
  infiltration: { x: 300, keyOffset: 18 },
  discharge: { x: 660, keyOffset: 18 },
  overflow: { x: 828, keyOffset: 28 },
};

/** The slot of a destination outside of the basin. */
export function getDestinationSlot({
  destination,
  side,
}: Readonly<{
  destination: Exclude<WaterDestination, "detained">;
  side: OverflowSide;
}>): DestinationSlot {
  const isOverflow = destination === "overflow";
  const { x, keyOffset } = PLACES[destination];
  const startX = isOverflow ? getSidedX({ x, side }) : x;
  const isLeftward = isOverflow
    ? side === "left"
    : destination === "infiltration";
  const direction = isLeftward ? -1 : 1;
  return {
    startX,
    direction,
    key: {
      x: startX - direction * keyOffset,
      y: STORMWATER_PLACES.slot.y - KEY_RISE,
    },
  };
}
