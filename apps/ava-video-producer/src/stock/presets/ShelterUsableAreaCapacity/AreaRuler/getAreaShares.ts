import { propEq } from "@avandar/utils";
import { SHELTER_CUES } from "../shelterCues.constants";
import { FLOOR, RULER } from "../shelterPlaces.constants";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

/** The way of one sleeping tile's share from the plan to the ruler. */
export type AreaShare = {
  /** The tile's ID. */
  id: string;
  /** Under the plan, below its own tile. */
  start: { x: number; y: number };
  /** Its left edge on the ruler. */
  slotX: number;
  /** The frames it leaves and lands on. */
  leaves: number;
  lands: number;
};

/** Between the lowest tiles and the shares under them. */
const UNDER_PLAN = 8;

/** Where each share starts: below its tile, and clear of its neighbors. */
function _getStarts({
  sleeping,
  width,
}: Readonly<{ sleeping: Input["floorTiles"]; width: number }>): number[] {
  const { x: left, fullWidth } = RULER;
  const starts = sleeping.reduce<number[]>((placed, { column }, index) => {
    const under = FLOOR.x + (column + 0.5) * FLOOR.tileWidth - width / 2;
    const free = index === 0 ? left : placed[index - 1] + width;
    return [...placed, Math.max(under, free)];
  }, []);
  return starts.map((start, index) => {
    // None starts so far right that the ones after it have no room.
    const rightmost = left + fullWidth - (starts.length - index) * width;
    return Math.min(start, rightmost);
  });
}

/**
 * The shares from left to right. They leave in that order, side by side, and
 * only move down and left, so none runs into another or over a tile.
 */
export function getAreaShares({
  floorTiles,
  travel,
  stagger,
}: Readonly<{
  floorTiles: Input["floorTiles"];
  /** Frames that one share is on its way. */
  travel: number;
  /** Frames from one share to the next, if there is time for them all. */
  stagger: number;
}>): AreaShare[] {
  const { sharesLanded, shares: cue } = SHELTER_CUES;
  const width = RULER.fullWidth / floorTiles.length;
  const sleeping = floorTiles
    .filter(propEq("role", "sleeping"))
    .sort((first, second) => {
      return first.column - second.column || first.row - second.row;
    });
  const numRows = Math.max(
    ...floorTiles.map(({ row }) => {
      return row + 1;
    }),
  );
  const starts = _getStarts({ sleeping, width });
  const step = Math.min(
    stagger,
    (sharesLanded - cue - travel) / Math.max(1, sleeping.length - 1),
  );
  return sleeping.map(({ id }, index) => {
    const leaves = cue + index * step;
    return {
      id,
      start: {
        x: starts[index],
        y: FLOOR.y + numRows * FLOOR.tileHeight + UNDER_PLAN,
      },
      slotX: RULER.x + index * width,
      leaves,
      lands: leaves + travel,
    };
  });
}
