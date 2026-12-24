import {
  FIT_TEXT_SIZES,
  getTextLinesFromLayout,
} from "../../primitives/FitText/wrapTextToLines";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";

/** The step of the type scale that each size of this graphic stands for. */
const STEPS = { 16: "md", 18: "xl", 20: "2xl" } as const;

/** A label's room, at a size that is a step of the type scale. */
export type ThemedRoom = LabelRoom & { fontSize: keyof typeof STEPS };

/** Whether a label keeps its words whole and ends above its room's bottom. */
function _isFitting({
  room,
  role,
}: Readonly<{ room: LabelRoom; role: ResolvedTypeStyle }>): boolean {
  const { bottom } = room;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...room,
      role,
      item: "qualify-apparent-conflict",
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  if (!measured.ok) {
    return false;
  }
  const { value } = measured;
  const lowest =
    room.y + getLastBaselineRise(value) + getLastLineDepthFromLayout(value);
  const words = room.text.trim().split(/\s+/u).join(" ");
  return lowest <= bottom && getTextLinesFromLayout(value).join(" ") === words;
}

/**
 * A label's room at the size the theme gives its step of the type scale. A
 * larger step is followed as far as whole words fit the room, and a smaller
 * one always. Larger letters start lower, so their tops stay in place.
 */
export function useThemedRoom({
  fontSize: usualSize,
  ...room
}: Readonly<ThemedRoom>): LabelRoom {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(STEPS[usualSize]);
  const rooms = FIT_TEXT_SIZES.map((fontSize) => {
    const growth = Math.max(0, fontSize - usualSize);
    return { ...room, fontSize, y: room.y + growth };
  });
  const [smallest] = rooms;
  const fitting = [...rooms].reverse().find((candidate) => {
    const { fontSize } = candidate;
    return (
      fontSize <= themeSize &&
      (fontSize <= usualSize || _isFitting({ room: candidate, role }))
    );
  });
  return fitting ?? smallest;
}
