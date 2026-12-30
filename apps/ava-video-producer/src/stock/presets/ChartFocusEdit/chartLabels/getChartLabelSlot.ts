import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ChartLabelRoom } from "./chartLabels.types";

/** The slot of one of the chart's labels at a fixed type size. */
export function getChartLabelSlot({
  room: { top: _top, ...room },
  item = "chart-focus-edit",
  ...style
}: Readonly<{
  room: ChartLabelRoom;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
  /** The graphic a failure names. */
  item?: string;
}>): WrappedTextSlot {
  return getRoomyLabelSlot({ ...room, ...style, item });
}
