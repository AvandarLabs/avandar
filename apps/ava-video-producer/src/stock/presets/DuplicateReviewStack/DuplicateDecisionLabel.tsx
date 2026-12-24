import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import type { Input } from "./DuplicateReviewStack.schema";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  status: keyof Input["labels"];
  labels: Input["labels"];
  x: number;
  y: number;
  opacity: number;
  /** The data text role's color by default. */
  color?: string;
};

const LABEL_SIZE = 12;

/** What became of a group, on one line. It is measured before it shows. */
export function DuplicateDecisionLabel({
  slotId,
  status,
  labels,
  x,
  y,
  opacity,
  color,
}: Readonly<Props>): ReactNode {
  const isMeasuring = useTextFitCollector() !== undefined;
  return opacity > 0 || isMeasuring ? (
    <g opacity={opacity}>
      <LabelInRoom
        fit={{ slotId, fieldPath: ["labels", status] }}
        text={labels[status]}
        x={x}
        y={y}
        width={416}
        fontSize={LABEL_SIZE}
        maxLines={1}
        bottom={y + 8}
        color={color}
      />
    </g>
  ) : undefined;
}
