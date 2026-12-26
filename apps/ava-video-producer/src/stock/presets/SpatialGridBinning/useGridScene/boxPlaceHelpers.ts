import { BOX_ROOMS, BOXES, MOST_SEATS } from "../gridPlaces.constants";
import type { Input } from "../SpatialGridBinning.schema";

/** Where one box of the result stands, and where tokens go in it. */
export type BoxPlace = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** The middle of its seats. */
  seatY: number;
  /** The middle of the strip that tokens pass through. */
  laneY: number;
};

/** The place of a box, by its number along the rows. */
export function getBoxPlace({
  cell,
  grid: { columns, rows },
}: Readonly<{ cell: number; grid: Input["grid"] }>): BoxPlace {
  const [width, height] = [BOXES.width / columns, BOXES.height / rows];
  const y = BOXES.y + Math.floor(cell / columns) * height;
  const { seatsTop, seatsBottom, laneUp } = BOX_ROOMS;
  return {
    ...{ y, width, height },
    x: BOXES.x + (cell % columns) * width,
    seatY: y + (seatsTop + height - seatsBottom) / 2,
    laneY: y + height - laneUp,
  };
}

/** Where a point sits in its box: side by side, or all on the one seat. */
export function getSeat({
  place,
  rank,
  numMembers,
}: Readonly<{ place: BoxPlace; rank: number; numMembers: number }>): {
  x: number;
  y: number;
} {
  const { seatLeft, seatStep, fullSeatUp } = BOX_ROOMS;
  return numMembers > MOST_SEATS
    ? { x: place.x + seatLeft, y: place.y + place.height - fullSeatUp }
    : { x: place.x + seatLeft + rank * seatStep, y: place.seatY };
}
