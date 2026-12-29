import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { WORK_SLAB } from "./WorkSlabGeometry.constants";
import type { Input } from "./WorkDecomposition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
};

/** Under the bracket, from the slab's left edge. */
const PAIR = { x: WORK_SLAB.x, y: 556, bottom: 562 };
/** From the end of the total to the start of its unit. */
const UNIT_DX = 7;
const TOTAL = { width: 60, fontSize: 16, maxLines: 1 } as const;
const UNIT = { width: 400, fontSize: 14, maxLines: 1 } as const;

/** The whole's total and its unit, side by side on one baseline. */
export function WorkTotal({
  input: { workItems, unitLabel, showEffortValues },
  accent,
}: Readonly<Props>): ReactNode {
  const { x, y, bottom } = PAIR;
  const total = workItems.reduce((sum, { effort }) => {
    return sum + effort;
  }, 0);
  const layout = useLabelInRoom({
    fit: { slotId: "totalEffort", fieldPath: ["workItems"] },
    text: String(total),
    x,
    y,
    bottom,
    ...TOTAL,
  });
  // The unit keeps its place when the total is hidden.
  const width = layout ? getPaintedWidthFromLayout(layout) : TOTAL.width;
  return (
    <>
      {showEffortValues ? (
        <PaintedFitText fitted={layout} color={accent} />
      ) : undefined}
      <LabelInRoom
        fit={{ slotId: "unitLabel", fieldPath: ["unitLabel"] }}
        text={unitLabel}
        x={x + width + UNIT_DX}
        y={y}
        bottom={bottom}
        {...UNIT}
      />
    </>
  );
}
