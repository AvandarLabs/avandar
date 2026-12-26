import { BARS, getByteLength, SCALE } from "./volumePlaceHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";

/** The part of a total that one item brings to it. */
export type TotalPiece = {
  id: string;
  /** The position of its item on the shelf. */
  index: number;
  /** Where it starts, after what is cut out before it. */
  x: number;
  /** Its length. What is cut out is taken from it, not added. */
  width: number;
};

/**
 * The pieces of a total, laid end to end from the zero of the scale. An item
 * without bytes has none.
 */
export function getPiecesFromItems({
  items,
  maximum,
}: Readonly<{
  items: Input["groups"][number]["items"];
  maximum: number;
}>): TotalPiece[] {
  return items.flatMap(({ id, bytes }, index) => {
    const before = getTotalBytes(items.slice(0, index));
    const length = getByteLength({ bytes, maximum });
    const cut = before > 0 ? Math.min(BARS.cut, length / 2) : 0;
    const start = SCALE.x + getByteLength({ bytes: before, maximum });
    return bytes > 0
      ? [{ id, index, x: start + cut, width: length - cut }]
      : [];
  });
}

/** All bytes of some items together. */
export function getTotalBytes(items: ReadonlyArray<{ bytes: number }>): number {
  return items.reduce((sum, { bytes }) => {
    return sum + bytes;
  }, 0);
}
