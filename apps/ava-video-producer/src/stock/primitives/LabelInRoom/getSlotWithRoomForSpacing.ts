import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getClassicSlotWithRoom } from "./getClassicSlotWithRoom";
import { getLeastBottomFromLayout } from "./getLeastBottomFromLayout";
import { getLetterReachFromLayout } from "./getLetterReachFromLayout";
import { getMeasuredSlotWithRoom } from "./getMeasuredSlotWithRoom";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Keeps a label that fits exactly from being refused a line by rounding. */
const ROUNDING = 1e-6;

/**
 * The slot of a label whose letters the theme sets apart, so that its painted
 * lines stay in its column and above `bottom`. Words move to the next line as
 * long as that line has room at the closest line height. Otherwise the
 * letters move closer, only as far as it takes. A label always gets the lines
 * it takes without any letter spacing. Read by `useLabelInRoom`.
 */
export function getSlotWithRoomForSpacing({
  slot,
  bottom,
}: Readonly<{ slot: WrappedTextSlot; bottom: number }>): WrappedTextSlot {
  const { letterSpacing = 0, ...unspaced } = slot.role;
  if (letterSpacing <= 0) {
    return slot;
  }
  const plain = getTextFitInsideOwnBounds({ ...slot, role: unspaced });
  if (!plain.ok) {
    return slot;
  }
  const { numLines: leastLines } = getLetterReachFromLayout(plain.value);
  const hasRoom = (layout: StockTextLayout): boolean => {
    return (
      getLetterReachFromLayout(layout).numLines <= leastLines ||
      getLeastBottomFromLayout(layout) <= bottom + ROUNDING
    );
  };
  return plain.value.profile === "classic"
    ? getClassicSlotWithRoom({ slot, hasRoom })
    : getMeasuredSlotWithRoom({ slot, hasRoom });
}
