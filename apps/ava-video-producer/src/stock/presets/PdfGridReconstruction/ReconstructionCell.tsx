import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GridLiteralCell } from "./GridLiteralCell";
import { getPdfGridSettledColumnX } from "./PdfGridTextGeometry";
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
/** Every literal occurrence keeps its original row and column identity. */
export function ReconstructionCell(props: Readonly<Props>): ReactNode {
  const { value, x, y, registration, isResult, rowIndex, columnIndex, width } =
    props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const settledX = getPdfGridSettledColumnX({
    isResult,
    columnIndex,
    columnWidth: width,
  });
  const entranceShiftY = !isResult
    ? Motion.mix({ t: registration, from: 8, to: 0 })
    : 0;
  const region = isResult ? "result" : "source";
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
        stroke={isResult ? props.accent : tokens.color.line}
      />
      <g opacity={isResult ? 1 : registration}>
        <GridLiteralCell
          value={value}
          x={x + 8}
          y={y + 17 + entranceShiftY}
          slotPrefix={`grid.${region}.rows.${rowIndex}.cells.${columnIndex}`}
          offsetX={x - settledX}
          offsetY={entranceShiftY}
        />
      </g>
    </g>
  );
}
