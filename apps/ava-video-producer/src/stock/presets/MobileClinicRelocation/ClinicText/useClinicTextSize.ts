import {
  FIT_TEXT_SIZES,
  getTextLinesFromLayout,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getClinicSlotFromRoom } from "./getClinicSlotFromRoom";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";

/** From this size on, words run into what stands over them. */
const LARGEST_SIZE = 20;

/** Whether words stay whole and end above the bottom of their room. */
function _isFitting({
  room,
  role,
}: Readonly<{ room: LabelRoom; role: ResolvedTypeStyle }>): boolean {
  const measured = getTextFitInsideOwnBounds(
    getClinicSlotFromRoom({ room, role, item: "mobile-clinic-relocation" }),
  );
  if (!measured.ok) {
    return false;
  }
  const { value } = measured;
  const lowest =
    room.y + getLastBaselineRise(value) + getLastLineDepthFromLayout(value);
  const words = room.text.trim().split(/\s+/u).join(" ");
  return (
    lowest <= room.bottom && getTextLinesFromLayout(value).join(" ") === words
  );
}

/**
 * The size of some words that belong together: the theme's size for them, as
 * far as every one of them has the room to stay whole. A smaller size is
 * always followed, down to the smallest one that words are fitted at.
 *
 * @param options.usualSize The size in Classic, which always fits: 12 for
 *   the theme's data type, or 14 for the `xs` step of its type scale.
 * @param options.getRooms The room of each of the words at one size.
 */
export function useClinicTextSize({
  usualSize,
  getRooms,
}: Readonly<{
  usualSize: 12 | 14;
  getRooms: (fontSize: FitTextSize) => LabelRoom[];
}>): FitTextSize {
  const { data: role } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const step = GraphicThemeHooks.useGraphicFontSize("xs");
  const themeSize = usualSize === 14 ? step : role.fontSize;
  const largest = Math.min(themeSize, LARGEST_SIZE);
  const fitting = [...FIT_TEXT_SIZES].reverse().find((fontSize) => {
    return (
      fontSize <= largest &&
      (fontSize <= usualSize ||
        getRooms(fontSize).every((room) => {
          return _isFitting({ room, role });
        }))
    );
  });
  return fitting ?? FIT_TEXT_SIZES[0];
}
