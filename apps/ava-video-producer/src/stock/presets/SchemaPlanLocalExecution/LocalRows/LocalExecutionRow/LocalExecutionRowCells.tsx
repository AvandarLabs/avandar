import { LiteralDataText } from "../../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../../primitives/useStockRawTextSlot";
import type { Input } from "../../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  index: number;
};

/** Renders one local row's checked literal category and numeric value cells. */
export function LocalExecutionRowCells({
  row,
  index,
}: Readonly<Props>): ReactNode {
  const categorySlot = useStockRawTextSlot(`localRows.${index}.category`);
  const valueSlot = useStockRawTextSlot(`localRows.${index}.value`);
  const baselineY = 363 + index * 32;
  return (
    <g>
      <LiteralDataText
        slotContext={categorySlot}
        value={row.category}
        x={60}
        y={baselineY}
      />
      <g data-raw-value={row.value}>
        <LiteralDataText
          slotContext={valueSlot}
          value={String(row.value)}
          x={310}
          y={baselineY}
        />
      </g>
    </g>
  );
}
