import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { translateWrappedConflictSlot } from "../FieldConflictTextGeometry";
import type { Input } from "../FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  fieldIndex: number;
  sourceIndex: number;
  labels: Input["labels"];
  x: number;
  top: number;
  isChosen: boolean;
  progress: number;
};

/**
 * Renders the result or retained-alternative heading inside a resolved
 * candidate card for `ConflictCandidateCopy`.
 */
export function ConflictCandidateHeading({
  fieldIndex,
  sourceIndex,
  labels,
  x,
  top,
  isChosen,
  progress,
}: Readonly<Props>): ReactNode {
  const headingSlot = useStockWrappedTextSlot(
    `fields.${fieldIndex}.candidates.${sourceIndex}.heading`,
  );
  if (progress <= 0) {
    return null;
  }
  const headingX = x + 12;
  const headingY = top + 14;
  return (
    <g opacity={progress}>
      <FitText
        slotContext={translateWrappedConflictSlot(
          headingSlot,
          headingX,
          headingY,
        )}
        text={isChosen ? labels.result : labels.alternatives}
        x={headingX}
        y={headingY}
        width={392}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
