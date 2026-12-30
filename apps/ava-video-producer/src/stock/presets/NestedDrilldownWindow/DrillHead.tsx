import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import {
  BASELINES,
  STAGE_X,
  WORD_BOTTOMS,
  WORD_INSET,
} from "./drillPlan/drillPlaces.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { DrillTypes } from "./drillPlan/useDrillTypes";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** The row over the groups, or one of the two in the window. */
  row: "row" | "detail" | "dimension";
  opacity: number;
  types: DrillTypes;
  fit: TextFitHint;
};

/** Words over the records on one line, on the stage or in the window. */
export function DrillHead({
  row,
  opacity,
  types,
  ...label
}: Readonly<Props>): ReactNode {
  const isInWindow = row !== "row";
  return opacity > 0 ? (
    <g opacity={opacity}>
      <RoomyLabel
        {...label}
        type={types.heads}
        x={STAGE_X.left + (isInWindow ? WORD_INSET : 0)}
        y={BASELINES[row]}
        width={STAGE_X.right - STAGE_X.left - 2 * WORD_INSET}
        maxLines={1}
        bottom={WORD_BOTTOMS[row]}
        card={isInWindow ? "surface" : undefined}
      />
    </g>
  ) : null;
}
