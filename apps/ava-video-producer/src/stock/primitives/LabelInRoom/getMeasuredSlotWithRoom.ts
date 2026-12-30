import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Enough halvings to find a letter spacing to a millionth of the type size. */
const NUM_HALVINGS = 20;

/**
 * The slot of a label in a font with measured letters. Its lines are broken
 * with the theme's letter spacing, so they always stay in their column. If
 * that takes a line there is no room for, the letters move closer until it is
 * no longer needed, and no further. Read by `getSlotWithRoomForSpacing`.
 */
export function getMeasuredSlotWithRoom({
  slot,
  hasRoom,
}: Readonly<{
  slot: WrappedTextSlot;
  /** Whether there is room below for all of a layout's lines. */
  hasRoom: (layout: StockTextLayout) => boolean;
}>): WrappedTextSlot {
  const { role } = slot;
  const { letterSpacing = 0 } = role;
  const fitted = getTextFitInsideOwnBounds(slot);
  if (!fitted.ok || hasRoom(fitted.value)) {
    return slot;
  }
  const getSlot = (spacing: number): WrappedTextSlot => {
    return { ...slot, role: { ...role, letterSpacing: spacing } };
  };
  // Closer letters never take more lines, so the limit is between the two.
  const { closer } = Array.from({ length: NUM_HALVINGS }).reduce<{
    closer: number;
    wider: number;
  }>(
    ({ closer: from, wider: to }) => {
      const middle = (from + to) / 2;
      const attempt = getTextFitInsideOwnBounds(getSlot(middle));
      return attempt.ok && hasRoom(attempt.value)
        ? { closer: middle, wider: to }
        : { closer: from, wider: middle };
    },
    { closer: 0, wider: letterSpacing },
  );
  return getSlot(closer);
}
