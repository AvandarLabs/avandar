import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QuarantineGeometry } from "./QuarantineGeometry";
import type { ReactNode } from "react";

type Props = {
  rows: readonly string[];
  x: number;
  isReload?: boolean;
  slotIds: readonly string[];
};
/** Literal row occurrences retain empty strings and exact whitespace. */
export function QuarantinedRows({
  rows,
  x,
  isReload = false,
  slotIds,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {rows.map((value, index) => {
        return (
          <g
            key={index}
            data-table-row={isReload ? undefined : index}
            data-raw-value={value}
            data-reload-row={isReload ? index : undefined}
          >
            <StockRect
              x={x}
              y={QuarantineGeometry.row(index, x).y}
              width={QuarantineGeometry.row(index, x).width}
              height={QuarantineGeometry.row(index, x).height}
              fill={tokens.color.surface}
              stroke={tokens.color.line}
            />
            <QuarantineRowText
              value={value}
              x={x}
              index={index}
              slotId={slotIds[index]}
            />
          </g>
        );
      })}
    </g>
  );
}

function QuarantineRowText({
  value,
  x,
  index,
  slotId,
}: Readonly<{
  value: string;
  x: number;
  index: number;
  slotId: string;
}>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const row = QuarantineGeometry.row(index, x);
  const delta = x - QuarantineGeometry.tableX;
  const context = {
    ...slot,
    x: row.textX,
    availableBounds: slot.availableBounds
      ? { ...slot.availableBounds, x: slot.availableBounds.x + delta }
      : undefined,
  };
  return (
    <LiteralDataText
      value={value}
      x={row.textX}
      y={row.textY}
      slotContext={context}
    />
  );
}
