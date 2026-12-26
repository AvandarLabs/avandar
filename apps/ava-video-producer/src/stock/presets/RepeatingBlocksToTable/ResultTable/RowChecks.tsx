import { STAGE } from "../layout/layout.constants";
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

/** A line along each row, from the section's name to its last value. */
export function RowChecks({
  input: { blocks },
  layout: { table, rows },
  accent,
  progress,
}: Readonly<Props>): ReactNode {
  const length = STAGE.right - table.left;
  return blocks.map(({ id }, blockIndex) => {
    return (
      <g key={id} data-row-check={id}>
        <CheckLine
          d={`M${table.left} ${rows[blockIndex].bottom} h${length}`}
          {...{ progress, accent, blockIndex }}
        />
      </g>
    );
  });
}
