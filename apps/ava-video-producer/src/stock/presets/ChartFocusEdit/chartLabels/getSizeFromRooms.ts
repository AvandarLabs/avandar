import {
  FIT_TEXT_SIZES,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { getLeastBottomFromLayout } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { getChartLabelSlot } from "./getChartLabelSlot";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { ChartLabelRoom, GetChartLabelRoom } from "./chartLabels.types";

/** Whether a label stays whole in its column, between its top and bottom. */
function _isFitting({
  room,
  role,
  fontSize,
}: Readonly<{
  room: ChartLabelRoom;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): boolean {
  // No letter reaches further over its baseline than its type size.
  if (room.y - fontSize < room.top) {
    return false;
  }
  const measured = getTextFitInsideOwnBounds({
    ...getChartLabelSlot({ room, role, fontSize }),
    // Larger type is no gain if it breaks a word in two.
    breakLongWords: false,
  });
  return measured.ok && getLeastBottomFromLayout(measured.value) <= room.bottom;
}

/**
 * The one size for labels that stand together: the theme's own, or the
 * largest smaller one at which all of them fit. Wrapped text comes in fixed
 * sizes only, so a theme's size between two of them takes the smaller. A theme
 * that asks for less than `leastSize` gets that.
 */
export function getSizeFromRooms({
  getRooms,
  role,
  themeSize,
  leastSize,
}: Readonly<{
  /** The labels that share one size, which may move with it. */
  getRooms: readonly GetChartLabelRoom[];
  role: ResolvedTypeStyle;
  /** The size the theme asks for. */
  themeSize: number;
  /** The size every label has room for. */
  leastSize: FitTextSize;
}>): FitTextSize {
  // Letters that a theme sets apart move closer before type gets smaller.
  const plain = { ...role, letterSpacing: undefined };
  const larger = FIT_TEXT_SIZES.filter((size) => {
    return size > leastSize && size <= themeSize;
  });
  return (
    larger.reverse().find((fontSize) => {
      return getRooms.every((getRoom) => {
        return _isFitting({ room: getRoom(fontSize), role: plain, fontSize });
      });
    }) ?? leastSize
  );
}
