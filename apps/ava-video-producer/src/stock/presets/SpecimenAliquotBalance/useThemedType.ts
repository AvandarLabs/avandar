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
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";

/** The sizes this graphic is laid out for, by step of the type scale. */
const SIZES = {
  "3xs": 12,
  xs: 14,
  md: 16,
  xl: 18,
  "2xl": 20,
} as const;

/** The room of a label, whatever its size. */
export type TypeRoom = Pick<
  LabelRoom,
  "text" | "width" | "maxLines" | "y" | "bottom"
>;

/** The size of some labels, and how much lower they start for it. */
export type ThemedType = {
  fontSize: FitTextSize;
  /** Larger letters start lower, so their tops stay in place. */
  drop: number;
};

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
      item: "specimen-aliquot-balance",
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
 * The size the theme gives a step of the type scale, for labels that belong
 * together. A larger step is followed as far as whole words fit every one of
 * their rooms, and a smaller one always.
 */
export function useThemedType({
  step,
  rooms,
}: Readonly<{
  step: keyof typeof SIZES;
  rooms: readonly TypeRoom[];
}>): ThemedType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  const usualSize = SIZES[step];
  const types = FIT_TEXT_SIZES.map((fontSize) => {
    return { fontSize, drop: Math.max(0, fontSize - usualSize) };
  });
  const fitting = [...types].reverse().find(({ fontSize, drop }) => {
    return (
      fontSize <= themeSize &&
      (fontSize <= usualSize ||
        rooms.every((room) => {
          return _isFitting({
            role,
            room: {
              ...room,
              x: 0,
              fontSize,
              y: room.y + drop,
              fit: { slotId: "themed-type", fieldPath: [] },
            },
          });
        }))
    );
  });
  return fitting ?? types[0];
}
