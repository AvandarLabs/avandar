import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";

/** The most lines any label may be measured on. */
const MOST_LINES = 8;

/** The widest letter spacing at which one word stays on one line. */
function _getSpacingFromWord({
  slot,
  word,
}: Readonly<{ slot: WrappedTextSlot; word: string }>): number {
  const { letterSpacing = 0, ...unspaced } = slot.role;
  // Only the column limits a word here, not the room under its label.
  const alone: WrappedTextSlot = {
    ...slot,
    text: word,
    y: slot.fontSize,
    availableBounds: undefined,
    maxLines: 1,
  };
  if (!getTextFitInsideOwnBounds({ ...alone, role: unspaced }).ok) {
    // It breaks however close its letters are.
    return letterSpacing;
  }
  const { role } = getSlotWithRoomForSpacing({
    slot: { ...alone, maxLines: MOST_LINES },
    bottom: alone.y,
  });
  return role.letterSpacing ?? 0;
}

/**
 * The slot of a label of this graphic, at the letter spacing and line height
 * it has room for. Letters that the theme sets apart move closer where a word
 * would otherwise break, and only as far as it takes to keep it whole. Read by
 * `ReferralLabel` and `useStateCaptionSlot`, which paint it, and by
 * `useThemedType`, which looks for the size.
 */
export function getReferralLabelSlot({
  role,
  ...room
}: Readonly<
  LabelRoom & {
    /** The theme's type style. */
    role: ResolvedTypeStyle;
    /** The graphic a failure names. */
    item: string;
  }
>): WrappedTextSlot {
  const { bottom } = room;
  const themed = getRoomyLabelSlot({ ...room, role });
  const words = room.text.split(/\s+/u).filter(Boolean);
  const { letterSpacing = 0 } = role;
  const spacing =
    letterSpacing > 0
      ? Math.min(
          letterSpacing,
          ...words.map((word) => {
            return _getSpacingFromWord({ slot: themed, word });
          }),
        )
      : letterSpacing;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot:
      spacing === letterSpacing
        ? themed
        : { ...themed, role: { ...role, letterSpacing: spacing } },
  });
  return { ...slot, role: getTypeStyleWithRoom({ slot, bottom }) };
}
