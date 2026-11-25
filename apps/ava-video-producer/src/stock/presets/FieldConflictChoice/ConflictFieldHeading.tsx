import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { translateWrappedConflictSlot } from "./FieldConflictTextGeometry";
import { getConflictChoicePositionFromField } from "./getConflictChoicePositionFromField";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  field: Input["fields"][number];
  fieldIndex: number;
  input: Input;
  y: number;
  progress: number;
};
function _renderFieldStatus(
  props: Readonly<Props>,
  statusSlot: ReturnType<typeof useStockWrappedTextSlot>,
  position: ReturnType<typeof getConflictChoicePositionFromField>,
): ReactNode {
  if (props.progress <= 0) {
    return undefined;
  }
  const statusX = position ? position.x + 12 : 272;
  const statusY = position ? position.top + 81 : props.y + 111;
  return (
    <g opacity={props.progress}>
      <FitText
        slotContext={translateWrappedConflictSlot(statusSlot, statusX, statusY)}
        text={
          position ? props.input.labels.selected : props.input.labels.unresolved
        }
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

/**
 * Field names and explicit review status identify each independent decision.
 */
export function ConflictFieldHeading(props: Readonly<Props>): ReactNode {
  const { field, fieldIndex, input, y, progress } = props;
  const labelSlot = useStockWrappedTextSlot(`fields.${fieldIndex}.label`);
  const statusSlot = useStockWrappedTextSlot(`fields.${fieldIndex}.status`);
  const position = getConflictChoicePositionFromField({
    field,
    input,
    y,
    progress,
  });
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
      {_renderFieldStatus(props, statusSlot, position)}
    </g>
  );
}
