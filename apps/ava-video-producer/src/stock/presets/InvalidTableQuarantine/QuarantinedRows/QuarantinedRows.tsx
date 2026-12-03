import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QuarantineGeometry } from "../QuarantineGeometry";
import { QuarantineRowText } from "./QuarantineRowText";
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
