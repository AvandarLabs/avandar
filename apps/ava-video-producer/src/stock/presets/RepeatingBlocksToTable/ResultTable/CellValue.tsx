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
  /** How much of it is there, from 0 to 1. */
  opacity: number;
};

/** What a cell says, in a dashed box if its section does not say it. */
export function CellValue({
  input,
  layout: { rows, fontSize },
  accent,
  blockIndex,
  fieldIndex,
  opacity,
}: Readonly<Props>): ReactNode {
  const { id } = input.fields[fieldIndex];
  const cell = getCellFromFieldId({ input, blockIndex, fieldId: id });
  const box = rows[blockIndex].cells[fieldIndex];
  return (
    <g data-field={id} data-cell-value={cell.text} opacity={opacity}>
      {cell.isMissing ? (
        <MissingBox
          data-cell-box={`${input.blocks[blockIndex].id}:${id}`}
          on="surface"
          {...{ box, accent }}
        />
      ) : undefined}
      <RoomLabel
        text={cell.text}
        room={box.words}
        fit={{
          slotId: `cells.${blockIndex}.${fieldIndex}.value`,
          fieldPath: cell.fieldPath,
        }}
        card="surface"
        fontSize={fontSize}
      />
    </g>
  );
}
