import { DuplicateDecisionAlternatives } from "./DuplicateDecisionAlternatives";
import { DuplicateDecisionStatus } from "./DuplicateDecisionStatus";
import type { Input } from "./DuplicateReviewStack.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  groupIndex: number;
  labels: Input["labels"];
  isResolved: boolean;
  x: number;
  y: number;
  isPair: boolean;
  progress: number;
};
/** Stack decisions and open-group review status stay in the group heading. */
export function DuplicateDecisionLabels({
  frame,
  groupIndex,
  labels,
  isResolved,
  x,
  y,
  isPair,
  progress,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {frame >= 70 && (!isPair || !isResolved) ? (
        <DuplicateDecisionStatus
          groupIndex={groupIndex}
          text={isResolved ? labels.retained : labels.unresolved}
          x={x}
          y={y}
          progress={progress}
        />
      ) : undefined}
      {isResolved && !isPair && frame >= 100 ? (
        <DuplicateDecisionAlternatives
          groupIndex={groupIndex}
          text={labels.alternatives}
          x={x}
        />
      ) : undefined}
    </g>
  );
}
