import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIT_TEXT_SIZES } from "../FitText/wrapTextToLines";
import { isLabelRoomFitting } from "./isLabelRoomFitting";
import type { LabelRoom } from "./getRoomyLabelSlot";

/**
 * A label's room at the size the theme gives a step of its type scale. A
 * larger step is followed as far as whole words fit the room, and a smaller
 * one always. Larger letters start lower, so their tops stay in place.
 */
export function useRoomAtThemeStep({
  room: { fontSize: usualSize, ...room },
  step,
  item,
}: Readonly<{
  /** The label's room at the size the graphic is laid out for. */
  room: LabelRoom;
  /** The step of the type scale that this size stands for. */
  step: string;
  /** The preset the label belongs to. */
  item: string;
}>): LabelRoom {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  const rooms = FIT_TEXT_SIZES.map((fontSize) => {
    const growth = Math.max(0, fontSize - usualSize);
    return { ...room, fontSize, y: room.y + growth };
  });
  const [smallest] = rooms;
  const fitting = [...rooms].reverse().find((candidate) => {
    const { fontSize } = candidate;
    return (
      fontSize <= themeSize &&
      (fontSize <= usualSize ||
        isLabelRoomFitting({ room: candidate, role, item }))
    );
  });
  return fitting ?? smallest;
}
