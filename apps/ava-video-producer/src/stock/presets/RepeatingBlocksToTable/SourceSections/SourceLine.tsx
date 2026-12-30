import { RoomLabel } from "../../../primitives/RoomyLabel/RoomLabel";
import { getCellFromFieldId } from "../getCellFromFieldId";
import { MissingBox } from "../MissingBox";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: TableLayout;
  accent: string;
  blockIndex: number;
  fieldIndex: number;
};

/** A field's name and what the section says about it, or that it does not. */
export function SourceLine({
  input,
  layout: { rows, fontSize },
  accent,
  blockIndex,
  fieldIndex,
}: Readonly<Props>): ReactNode {
  const { id, label } = input.fields[fieldIndex];
  const cell = getCellFromFieldId({ input, blockIndex, fieldId: id });
  const line = rows[blockIndex].lines[fieldIndex];
  const slotId = `sections.${blockIndex}.${fieldIndex}`;
  return (
    <>
      <RoomLabel
        text={`${label}:`}
        room={line.label}
        fit={{
          slotId: `${slotId}.field`,
          fieldPath: ["fields", fieldIndex, "label"],
        }}
        fontSize={fontSize}
      />
      {cell.isMissing ? (
        <MissingBox
          data-source-value={`${input.blocks[blockIndex].id}:${id}`}
          box={line.value}
          on="ground"
          accent={accent}
        />
      ) : undefined}
      <RoomLabel
        text={cell.text}
        room={line.value.words}
        fit={{ slotId: `${slotId}.value`, fieldPath: cell.fieldPath }}
        fontSize={fontSize}
      />
    </>
  );
}
