import { FitText } from "../../primitives/FitText/FitText";
import type { Input } from "./DuplicateReviewStack.schema";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  frame: number;
  labels: Input["labels"];
  isResolved: boolean;
  x: number;
  y: number;
  isPair: boolean;
  progress: number;
};
/** Stack decisions and open-group review status stay in the group heading. */
export function DuplicateDecisionLabels(props: Readonly<Props>): ReactNode {
  const { frame, groupIndex, labels, isResolved, x, y, isPair, progress } =
    props;
  const status = isResolved ? "retained" : "unresolved";
  return (
    <g>
      {frame >= 70 && (!isPair || !isResolved) ? (
        <g opacity={progress}>
          <FitText
            fit={{
              slotId: `groups.${groupIndex}.decision.${status}`,
              fieldPath: ["labels", status],
            }}
            text={isResolved ? labels.retained : labels.unresolved}
            x={x}
            y={y - 22}
            width={416}
            fontSize={12}
            maxLines={1}
            breakLongWords
            normalizeWhitespace
          />
        </g>
      ) : undefined}
      {isResolved && !isPair && frame >= 100 ? (
        <FitText
          fit={{
            slotId: `groups.${groupIndex}.decision.alternatives`,
            fieldPath: ["labels", "alternatives"],
          }}
          text={labels.alternatives}
          x={x}
          y={418}
          width={416}
          fontSize={12}
          maxLines={1}
          breakLongWords
          normalizeWhitespace
        />
      ) : undefined}
    </g>
  );
}
