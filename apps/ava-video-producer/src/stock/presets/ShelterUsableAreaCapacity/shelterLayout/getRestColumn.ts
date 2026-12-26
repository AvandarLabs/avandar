import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { PLAN_COLUMN } from "../shelterPlaces.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { RestColumn } from "./shelterLayout.types";

/**
 * The column of the words of the rest. On one line they start under it. Words
 * too long for that end with the column of the plan.
 */
export function getRestColumn({
  text,
  restLeft,
  role,
  fontSize,
}: Readonly<{
  text: string;
  /** Where the rest starts on the ruler. */
  restLeft: number;
  /** The theme's type style. */
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): RestColumn {
  const { x, right } = PLAN_COLUMN;
  const width = right - x;
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  const isUnderRest =
    layout !== undefined &&
    getLetterReachFromLayout(layout).numLines === 1 &&
    restLeft + getPaintedWidthFromLayout(layout) <= right;
  return isUnderRest
    ? { x: restLeft, width: right - restLeft, anchor: "start" }
    : { x: right, width, anchor: "end" };
}
