import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { translateWrappedDuplicateSlot } from "./DuplicateReviewTextGeometry";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  text: string;
  x: number;
  y: number;
  progress: number;
};

/**
 * Renders the group decision or unresolved review label for
 * `DuplicateDecisionLabels`.
 */
export function DuplicateDecisionStatus({
  groupIndex,
  text,
  x,
  y,
  progress,
}: Readonly<Props>): ReactNode {
  const decisionSlot = translateWrappedDuplicateSlot(
    useStockWrappedTextSlot(`groups.${groupIndex}.decision`),
    x,
    y - 22,
  );
  return (
    <g opacity={progress}>
      <FitText
        slotContext={decisionSlot}
        text={text}
        x={x}
        y={y - 22}
        width={416}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
