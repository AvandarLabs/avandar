import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GridLiteralCell } from "./GridLiteralCell";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  registration: number;
  isResult: boolean;
  rowIndex: number;
  columnIndex: number;
  width: number;
  accent: string;
};

function _getCellBounds({
  isResult,
  rowIndex,
  columnIndex,
  x,
  y,
  width,
}: Readonly<Props>) {
  const region = isResult ? "result" : "source";
  return {
    slotPrefix: `grid.${region}.rows.${rowIndex}.cells.${columnIndex}`,
    fieldPath: ["grid", "rows", rowIndex, columnIndex],
    bounds: { x: x + 0.5, y: y + 0.5, width: width - 1, height: 63 },
  };
}
/** Every literal occurrence keeps its original row and column identity. */
export function ReconstructionCell(props: Readonly<Props>): ReactNode {
  const {
    value,
    x,
    y,
    registration,
    isResult,
    rowIndex,
    columnIndex,
    width,
    accent,
  } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const rise = isResult ? 0 : Motion.mix({ t: registration, from: 8, to: 0 });
  return (
    <g>
      <StockRect
        data-source-cell={!isResult ? `${rowIndex}:${columnIndex}` : undefined}
        data-result-cell={isResult ? `${rowIndex}:${columnIndex}` : undefined}
        x={x}
        y={y}
        width={width}
        height={64}
        fill="none"
        stroke={isResult ? accent : tokens.color.line}
      />
      <g opacity={isResult ? 1 : registration}>
        <GridLiteralCell
          cell={_getCellBounds(props)}
          value={value}
          x={x + 8}
          y={y + 17 + rise}
        />
      </g>
    </g>
  );
}
