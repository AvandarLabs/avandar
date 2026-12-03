import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { ConflictFieldStatus } from "./ConflictFieldStatus";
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
 * Field names and explicit review status identify each independent decision.
 */
export function ConflictFieldHeading({
  field,
  fieldIndex,
  input,
  y,
  progress,
}: Readonly<Props>): ReactNode {
  const labelSlot = useStockWrappedTextSlot(`fields.${fieldIndex}.label`);
  return (
    <g>
      <FitText
        slotContext={labelSlot}
        text={field.label}
        x={44}
        y={y + 10}
        width={420}
        fontSize={14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
      {progress > 0 ? (
        <ConflictFieldStatus
          field={field}
          fieldIndex={fieldIndex}
          input={input}
          y={y}
          progress={progress}
        />
      ) : null}
    </g>
  );
}
