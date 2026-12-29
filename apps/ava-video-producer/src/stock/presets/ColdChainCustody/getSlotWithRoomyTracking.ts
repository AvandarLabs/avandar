import { cacheByOwnerAndContent } from "../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getPaintedWidthFromLayout } from "./getPaintedWidthFromLayout";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The room a label is painted in. */
type Room = { width: number; bottom: number };

/** How much of the theme's letter spacing to try, all of it first. */
const TRACKING_SHARES = [1, 0.75, 0.5, 0.25];
/** How much of the width to break lines for, all of it first. */
const WRAP_SHARES = [1, 0.9, 0.8, 0.7, 0.6, 0.5];
/** The line height that labels in this picture have room for. */
const LINE_HEIGHT = 1.3;

function _isWhole({
  slot,
  room,
}: Readonly<{ slot: WrappedTextSlot; room: Room }>): boolean {
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: { ...slot.role, lineHeight: LINE_HEIGHT },
  });
  if (!measured.ok || getPaintedWidthFromLayout(measured.value) > room.width) {
    return false;
  }
  const { numLines } = getLetterReachFromLayout(measured.value);
  const lastBaseline = slot.y + (numLines - 1) * LINE_HEIGHT * slot.fontSize;
  const depth = getLastLineDepthFromLayout(measured.value);
  return lastBaseline + depth <= room.bottom;
}

const findRoomySlot = cacheByOwnerAndContent(
  (
    role: ResolvedTypeStyle,
    {
      slot: unstyled,
      room,
    }: Readonly<{ slot: Omit<WrappedTextSlot, "role">; room: Room }>,
  ): WrappedTextSlot => {
    const slot: WrappedTextSlot = { ...unstyled, role };
    const { width } = slot;
    const { letterSpacing = 0, ...untracked } = role;
    if (letterSpacing <= 0) {
      return slot;
    }
    const candidates = TRACKING_SHARES.flatMap((share) => {
      const tracked = { ...role, letterSpacing: share * letterSpacing };
      return WRAP_SHARES.map((part) => {
        return { ...slot, role: tracked, width: part * width };
      });
    });
    const roomy = candidates.find((candidate) => {
      return _isWhole({ slot: candidate, room });
    });
    return roomy ?? { ...slot, role: untracked };
  },
);

/**
 * A label's slot with as much of the theme's letter spacing as there is room
 * for. A label first takes more lines to keep all of it, and then its letters
 * move closer. Without room for any, it is set as in a theme that names none.
 */
export function getSlotWithRoomyTracking({
  slot: { role, ...slot },
  room,
}: Readonly<{ slot: WrappedTextSlot; room: Room }>): WrappedTextSlot {
  return findRoomySlot(role, { slot, room });
}
