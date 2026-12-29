import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithOpenLines } from "../../../primitives/LabelInRoom/getTypeStyleWithOpenLines";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { CargoLabelRoom } from "./cargoLabel.types";

/** How far the tallest letters reach over their baseline, by type size. */
const LETTER_RISE = 0.785;

type Options = {
  room: CargoLabelRoom;
  fontSize: FitTextSize;
  /** The theme's type style for words. */
  role: ResolvedTypeStyle;
  /** The graphic a failure names. */
  item: string;
};

/** Some words where they are to be painted. */
export type CargoLabelLayout = {
  slot: WrappedTextSlot;
  /** Whether every word is whole and all of them are inside their room. */
  isRoomy: boolean;
};

/** The words from the top of their room, as open as it allows. */
function _getSlotFromTop({
  room,
  fontSize,
  role,
  item,
}: Readonly<Options>): WrappedTextSlot {
  const { text, x, anchor, width, maxLines, top, bottom } = room;
  const { slotId, fieldPath, isExact } = room;
  const asked = getRoomyLabelSlot({
    ...{ text, x, anchor, width, maxLines, bottom, fontSize, item },
    y: top + LETTER_RISE * fontSize,
    role: getTypeStyleWithOpenLines(role),
    fit: { slotId, fieldPath: [...fieldPath] },
  });
  if (isExact && role.fontId !== "arial") {
    return asked;
  }
  const slot = getSlotWithRoomForSpacing({ slot: asked, bottom });
  return { ...slot, role: getTypeStyleWithRoom({ slot, bottom }) };
}

/**
 * Where to paint some words at one type size, for `useCargoLabel`. They
 * follow the theme's letter spacing and line height as far as the room
 * allows, and start at its top or end at its bottom.
 */
export function getCargoLayoutFromRoom(
  options: Readonly<Options>,
): CargoLabelLayout {
  const { room } = options;
  const slot = _getSlotFromTop(options);
  const measured = getTextFitInsideOwnBounds(slot);
  if (!measured.ok) {
    return { slot, isRoomy: false };
  }
  const { value } = measured;
  const lowest =
    slot.y + getLastBaselineRise(value) + getLastLineDepthFromLayout(value);
  const spare = room.bottom - lowest;
  const words = room.text.trim().split(/\s+/u).join(" ");
  return {
    slot:
      room.side === "bottom" && spare > 0
        ? { ...slot, y: slot.y + spare }
        : slot,
    isRoomy: spare >= 0 && getTextLinesFromLayout(value).join(" ") === words,
  };
}
