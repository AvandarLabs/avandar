import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Half of how far capital letters reach over their baseline, by type size. */
const HALF_RISE = 0.36;

/**
 * The height in the middle of a label's first line, for a sample or a count
 * that stands beside it.
 */
export function getFirstLineMiddle({
  y,
  fontSize,
}: Readonly<Pick<WrappedTextSlot, "y" | "fontSize">>): number {
  return y - HALF_RISE * fontSize;
}
