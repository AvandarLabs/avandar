import { SHADE_PLACES } from "../getShadeLayoutFromInput";

/** Where the samples of the names and of the stage stand, from the left. */
export type KeyPlaces = { nameX: number; stageX: number };

const { left, right, indent, gap } = SHADE_PLACES.keys;

/**
 * The stage starts where the new shade of the site starts, or as near to it as
 * the names allow. They stand after it, or in front of it where that brings it
 * nearer to its shade.
 */
export function getKeyPlacesFromWidths({
  stripX,
  name,
  stage,
}: Readonly<{
  stripX: number;
  /** How wide the widest name of the site is. */
  name: number;
  /** How wide the word for the stage is. */
  stage: number;
}>): KeyPlaces {
  const nameSpan = indent + name + gap;
  const stageSpan = indent + stage;
  const first = Math.max(left, Math.min(stripX, right - nameSpan - stageSpan));
  const second = Math.min(right - stageSpan, Math.max(stripX, left + nameSpan));
  return Math.abs(first - stripX) <= Math.abs(second - stripX)
    ? { stageX: first, nameX: first + stageSpan + gap }
    : { stageX: second, nameX: second - nameSpan };
}
