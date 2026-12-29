import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ReactNode } from "react";

type Props = Omit<LabelRoom, "fontSize"> & {
  /** What stays at `y`: the middle of the lines, or the last one of them. */
  hold: "middle" | "last";
};

const SHARES = { middle: 0.5, last: 1 };

/** A label that grows up from its place, or up and down, line by line. */
export function CohortLabel({
  hold,
  maxLines,
  ...room
}: Readonly<Props>): ReactNode {
  const fitted = useLabelInRoom({ ...room, fontSize: 12, maxLines });
  const rise = fitted ? getLastBaselineRise(fitted) * SHARES[hold] : 0;
  return (
    <g transform={`translate(0 ${-rise})`}>
      <PaintedFitText fitted={fitted} />
    </g>
  );
}
