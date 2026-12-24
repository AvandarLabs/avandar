import {
  FIT_TEXT_SIZES,
  type FitTextSize,
  getTextLinesFromLayout,
} from "../../primitives/FitText/wrapTextToLines";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The room of a label, from its usual first baseline down. */
export type PickerRoom = {
  text: string;
  width: number;
  maxLines: number;
  y: number;
  bottom: number;
};

/** The size of some labels, and how much lower they start for it. */
export type PickerType = {
  fontSize: FitTextSize;
  /** Larger letters start lower, so their tops stay in place. */
  drop: number;
};

/** The most lines a label is measured on when nothing else limits it. */
const MOST_LINES = 8;

/** The supported sizes up to the theme's own, the largest first. */
export function getPickerSizes(themeSize: number): FitTextSize[] {
  const sizes = FIT_TEXT_SIZES.filter((size) => {
    return size <= themeSize;
  });
  return sizes.length > 0 ? [...sizes].reverse() : [FIT_TEXT_SIZES[0]];
}

/** A label as the theme sets it in a column, or undefined if it cannot be. */
export function getPickerLabelLayout({
  role,
  fontSize,
  ...room
}: Readonly<
  Pick<PickerRoom, "text" | "width"> &
    Partial<Pick<PickerRoom, "maxLines">> & {
      role: ResolvedTypeStyle;
      fontSize: FitTextSize;
    }
>): StockTextLayout | undefined {
  const measured = getTextFitInsideOwnBounds(
    getRoomyLabelSlot({
      maxLines: MOST_LINES,
      ...room,
      role,
      fontSize,
      x: 0,
      y: fontSize,
      bottom: Infinity,
      item: "grouped-value-picker",
      fit: { slotId: "themed-type", fieldPath: [] },
    }),
  );
  return measured.ok ? measured.value : undefined;
}

/** Whether a label keeps its words whole and ends above its room's bottom. */
function _isFitting({
  room,
  role,
  type: { fontSize, drop },
}: Readonly<{
  room: PickerRoom;
  role: ResolvedTypeStyle;
  type: PickerType;
}>): boolean {
  const layout = getPickerLabelLayout({ ...room, role, fontSize });
  if (!layout) {
    return false;
  }
  const lowest =
    room.y +
    drop +
    getLastBaselineRise(layout) +
    getLastLineDepthFromLayout(layout);
  const words = room.text.trim().split(/\s+/u).join(" ");
  return (
    lowest <= room.bottom && getTextLinesFromLayout(layout).join(" ") === words
  );
}

/**
 * The size of labels that belong together. A theme's larger step is followed
 * as far as whole words fit every room, and a smaller one always.
 */
export function getPickerTypeFromRooms({
  role,
  themeSize,
  usualSize,
  rooms,
}: Readonly<{
  role: ResolvedTypeStyle;
  themeSize: number;
  usualSize: number;
  rooms: readonly PickerRoom[];
}>): PickerType {
  const types = getPickerSizes(themeSize).map((fontSize) => {
    return { fontSize, drop: Math.max(0, fontSize - usualSize) };
  });
  return (
    types.find((type) => {
      return (
        type.fontSize <= usualSize ||
        rooms.every((room) => {
          return _isFitting({ room, role, type });
        })
      );
    }) ?? types[types.length - 1]
  );
}
