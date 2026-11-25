import { FitText } from "../../../primitives/FitText/FitText";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { ConflictCandidateHeading } from "./ConflictCandidateHeading";
import { useConflictCandidateSlots } from "./useConflictCandidateSlots";
import type { Input } from "../FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  fieldIndex: number;
  sourceIndex: number;
  sourceLabel: string;
  value: string;
  labels: Input["labels"];
  x: number;
  top: number;
  isChosen: boolean;
  isResolved: boolean;
  progress: number;
};

/** Result or alternative headings stay attached to the actual source value. */
export function ConflictCandidateCopy(props: Readonly<Props>): ReactNode {
  const { fieldIndex, sourceIndex, sourceLabel, value, x, top } = props;
  const contentX = x + 12;
  const { sourceSlot, valueSlot } = useConflictCandidateSlots({
    fieldIndex,
    sourceIndex,
    contentX,
    top,
  });
  return (
    <g>
      {props.isResolved && props.progress > 0 ? (
        <ConflictCandidateHeading
          fieldIndex={fieldIndex}
          sourceIndex={sourceIndex}
          labels={props.labels}
          x={x}
          top={top}
          isChosen={props.isChosen}
          progress={props.progress}
        />
      ) : null}
      <FitText
        slotContext={sourceSlot}
        text={sourceLabel}
        x={contentX}
        y={top + 31}
        width={392}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
      <LiteralDataText
        slotContext={valueSlot}
        value={value}
        x={contentX}
        y={top + 54}
      />
    </g>
  );
}
