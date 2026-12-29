import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import {
  PUSHDOWN_USUAL_SIZE,
  PUSHDOWN_SOURCE,
} from "../pushdownPlaces.constants";
import { STOPPED_NOTE } from "./usePushdownRowType";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  rowIndex: number;
  x: number;
  color: string;
  box: TextFitContainer;
};

/** Half the height of small letters, as a share of the type size. */
const HALF_CAPITAL = 0.36;

/** What the condition says about a row that stays at the source. */
export function PushdownNote({
  rowIndex,
  x,
  color,
  box,
}: Readonly<Props>): ReactNode {
  const { width } = PUSHDOWN_SOURCE.value;
  const middle = box.top + box.height / 2;
  return (
    <LabelInRoom
      {...{ x, width, color }}
      text={STOPPED_NOTE}
      y={middle + HALF_CAPITAL * PUSHDOWN_USUAL_SIZE}
      bottom={box.top + box.height}
      fontSize={PUSHDOWN_USUAL_SIZE}
      maxLines={1}
      fit={{ slotId: `sourceRows.${rowIndex}.note`, fieldPath: [] }}
    />
  );
}
