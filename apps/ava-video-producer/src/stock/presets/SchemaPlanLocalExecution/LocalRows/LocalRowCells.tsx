import { ExecutionLiteral } from "../ExecutionLiteral";
import { PLAN_ROWS } from "../planLayout.constants";
import { LocalRowBars } from "./LocalRowBars";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  index: number;
  /** The upper edge of the row. */
  top: number;
  showRows: boolean;
  color: string | undefined;
  accent: string;
};

/** From the upper edge of a row to its values. */
const BASELINE = 21;

/** The exact values of a row, or a bar for each where they stay hidden. */
export function LocalRowCells({
  row: { id, category, value },
  index,
  top,
  showRows,
  color,
  accent,
}: Readonly<Props>): ReactNode {
  const { left, width, height } = PLAN_ROWS;
  const container = { left, top, width, height, radius: 0, stroke: 0.5 };
  const getFit = (field: "category" | "value") => {
    const fieldPath = ["rows", index, field];
    return { slotId: fieldPath.join("."), fieldPath, container };
  };
  const y = top + BASELINE;
  const { category: categoryX, measure: measureX } = PLAN_ROWS;
  return showRows ? (
    <g>
      <ExecutionLiteral
        {...{ y, color }}
        value={category}
        x={categoryX}
        room={240}
        fit={getFit("category")}
      />
      <g data-raw-value={value}>
        <ExecutionLiteral
          {...{ y, color }}
          value={String(value)}
          x={measureX}
          room={200}
          fit={getFit("value")}
        />
      </g>
    </g>
  ) : (
    <LocalRowBars {...{ id, top, accent }} />
  );
}
