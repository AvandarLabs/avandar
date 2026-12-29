import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { COLUMN } from "../evidenceLayout.constants";
import { HEADING_ROOMS, useHeadingType } from "../useHeadingType";
import { RowCount } from "./RowCount";
import { TypeDecision } from "./TypeDecision";
import type { Input } from "../LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Left edge of what belongs to the whole table. */
const LEFT = 40;

/**
 * The words around the table. The guess stays over its column in both
 * policies, and the decision has a place of its own.
 */
export function TypeEvidenceHeadings({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const { copy, labels, values } = input;
  const type = useHeadingType(input);
  const { context, column, origin, verdict, rows } = HEADING_ROOMS;
  return (
    <g>
      <RoomyLabel
        {...{ ...context, x: LEFT, text: copy.context, type: type.context }}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <RoomyLabel
        {...{ ...column, x: LEFT, text: labels.column, type: type.column }}
        fit={{ slotId: "labels.column", fieldPath: ["labels", "column"] }}
      />
      <RoomyLabel
        {...{ ...origin, text: copy.source, type: type.heads }}
        x={COLUMN.source}
        fit={{ slotId: "copy.source", fieldPath: ["copy", "source"] }}
      />
      <RoomyLabel
        {...{ ...origin, text: copy.result, type: type.heads }}
        x={COLUMN.result}
        fit={{ slotId: "copy.result", fieldPath: ["copy", "result"] }}
      />
      <RoomyLabel
        {...{ ...verdict, text: labels.provisional, type: type.heads }}
        x={COLUMN.source}
        fit={{
          slotId: "labels.provisional",
          fieldPath: ["labels", "provisional"],
        }}
      />
      <TypeDecision {...{ input, frame }} type={type.heads} />
      <RoomyLabel
        {...{ ...rows, x: LEFT, text: labels.rows, type: type.rows }}
        fit={{ slotId: "labels.rows", fieldPath: ["labels", "rows"] }}
      />
      <RowCount numRows={values.length} />
    </g>
  );
}
