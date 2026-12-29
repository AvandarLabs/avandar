import { RoomLabel } from "../../../primitives/RoomyLabel/RoomLabel";
import { TableCard } from "./TableCard";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = { input: Input; layout: TableLayout; accent: string };

/** The names of the fields, each over the column that shares it. */
export function TableHeads({
  input,
  layout: { table, heads, fontSize },
  accent,
}: Readonly<Props>): ReactNode {
  const { left, nameWidth, columnWidth } = table;
  return (
    <>
      {input.fields.map(({ id, label }, fieldIndex) => {
        const x = left + nameWidth + fieldIndex * columnWidth;
        return (
          <g key={id}>
            <TableCard
              data-output-field={id}
              tone="elevated"
              width={columnWidth}
              top={heads.top}
              bottom={heads.bottom}
              {...{ x, accent }}
            />
            <RoomLabel
              text={label}
              room={heads.labels[fieldIndex]}
              fit={{
                slotId: `fields.${fieldIndex}.label`,
                fieldPath: ["fields", fieldIndex, "label"],
              }}
              card="elevated"
              fontSize={fontSize}
            />
          </g>
        );
      })}
    </>
  );
}
