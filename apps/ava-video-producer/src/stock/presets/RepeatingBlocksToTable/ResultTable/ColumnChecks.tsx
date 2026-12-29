import { prop } from "@avandar/utils";
import { CheckLine } from "./CheckLine";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: TableLayout;
  accent: string;
  /** How far the lines have come, from 0 to 1. */
  progress: number;
};

/** A line down each column, from its head through every section's value. */
export function ColumnChecks({
  input: { fields },
  layout: { table, heads, rows },
  accent,
  progress,
}: Readonly<Props>): ReactNode {
  const lowest = Math.max(...rows.map(prop("bottom")));
  return fields.map(({ id }, index) => {
    const x = table.left + table.nameWidth + index * table.columnWidth;
    return (
      <g key={id} data-column-check={id}>
        <CheckLine
          d={`M${x} ${heads.bottom} v${lowest - heads.bottom}`}
          {...{ progress, accent }}
        />
      </g>
    );
  });
}
