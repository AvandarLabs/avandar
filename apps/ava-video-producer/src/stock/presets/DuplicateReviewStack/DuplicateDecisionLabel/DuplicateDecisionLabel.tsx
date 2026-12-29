import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { OneLineLabel } from "../OneLineLabel";
import { DECISION_LABEL_SIZE } from "./DuplicateDecisionLabel.constants";
import type { Input } from "../DuplicateReviewStack.schema";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  status: keyof Input["labels"];
  labels: Input["labels"];
  x: number;
  y: number;
  opacity: number;
  width?: number;
  anchor?: "start" | "end";
  /** The data text role's color by default. */
  color?: string;
};

/** The width over a group's cards. */
const STATUS_WIDTH = 416;

/** What became of a group, on one line. It is measured before it shows. */
export function DuplicateDecisionLabel({
  slotId,
  status,
  labels,
  x,
  y,
  opacity,
  width = STATUS_WIDTH,
  anchor,
  color,
}: Readonly<Props>): ReactNode {
  const isMeasuring = useTextFitCollector() !== undefined;
  return opacity > 0 || isMeasuring ? (
    <g opacity={opacity}>
      <OneLineLabel
        fit={{ slotId, fieldPath: ["labels", status] }}
        text={labels[status]}
        x={x}
        y={y}
        width={width}
        anchor={anchor}
        fontSize={DECISION_LABEL_SIZE}
        color={color}
      />
    </g>
  ) : undefined;
}
