import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { translateWrappedConflictSlot } from "../FieldConflictTextGeometry";
import { getConflictChoicePositionFromField } from "../getConflictChoicePositionFromField";
import type { Input } from "../FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  field: Input["fields"][number];
  fieldIndex: number;
  input: Input;
  y: number;
  progress: number;
};

/**
 * Renders the explicit selected or unresolved status caption below a conflict
 * field for `ConflictFieldHeading`.
 */
export function ConflictFieldStatus({
  field,
  fieldIndex,
  input,
  y,
  progress,
}: Readonly<Props>): ReactNode {
  const statusSlot = useStockWrappedTextSlot(`fields.${fieldIndex}.status`);
  if (progress <= 0) {
    return null;
  }
  const position = getConflictChoicePositionFromField({
    field,
    input,
    y,
    progress,
  });
  const statusX = position ? position.x + 12 : 272;
  const statusY = position ? position.top + 81 : y + 111;
  return (
    <g opacity={progress}>
      <FitText
        slotContext={translateWrappedConflictSlot(statusSlot, statusX, statusY)}
        text={position ? input.labels.selected : input.labels.unresolved}
        x={statusX}
        y={statusY}
        width={392}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
