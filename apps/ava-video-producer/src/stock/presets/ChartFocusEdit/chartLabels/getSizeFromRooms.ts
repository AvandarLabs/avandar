import { FIT_TEXT_SIZES } from "../../../primitives/FitText/wrapTextToLines";
import { getLeastBottomFromLayout } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { getChartLabelSlot } from "./getChartLabelSlot";
import { getMeasuredSizeFromSize } from "./getMeasuredSizeFromSize";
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
  fontSize: number;
}>): boolean {
  const measuredSize = getMeasuredSizeFromSize(fontSize);
  // No letter reaches further over its baseline than its type size.
  if (!measuredSize || room.y - fontSize < room.top) {
    return false;
  }
  const measured = getTextFitInsideOwnBounds({
    ...getChartLabelSlot({ room, role, fontSize: measuredSize }),
    // Larger type is no gain if it breaks a word in two.
    breakLongWords: false,
  });
  return measured.ok && getLeastBottomFromLayout(measured.value) <= room.bottom;
}

/**
 * The one size for labels that stand together: the size asked for where all of
 * them fit, or the largest fixed one below it at which they do. A size up to
 * `roomySize` is never made smaller, because every label has room for that.
 */
export function getSizeFromRooms({
  getRooms,
  role,
  askedSize,
  roomySize,
}: Readonly<{
  /** The labels that share one size, which may move with it. */
  getRooms: readonly GetChartLabelRoom[];
  role: ResolvedTypeStyle;
  askedSize: number;
  roomySize: number;
}>): number {
  // Letters that a theme sets apart move closer before type gets smaller.
  const plain = { ...role, letterSpacing: undefined };
  const smaller = FIT_TEXT_SIZES.filter((size) => {
    return size < askedSize;
  });
  const larger = [askedSize, ...smaller.reverse()].filter((size) => {
    return size > roomySize;
  });
  return (
    larger.find((fontSize) => {
      return getRooms.every((getRoom) => {
        return _isFitting({ room: getRoom(fontSize), role: plain, fontSize });
      });
    }) ?? Math.min(askedSize, roomySize)
  );
}
