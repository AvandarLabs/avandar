import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LocalCellValues } from "./LocalCellValues";
import { ThresholdShutter } from "./ThresholdShutter";
import type { Input } from "./MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = {
  cell: Input["cells"][number];
  index: number;
  minimum: number;
  showLocalCounts: boolean;
  frame: number;
};
/** Complete local aggregates retain their counts beside the release gate. */
export function LocalAggregateCell({
  cell,
  index,
  minimum,
  showLocalCounts,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const x = 40 + (index % 2) * 190;
  const y = 170 + Math.floor(index / 2) * 100;
  const container = {
    left: x,
    top: y,
    width: 170,
    height: 88,
    radius: scales.corner(tokens.corner.cell),
    stroke: 0.5,
  };
  return (
    <g>
      <StockRect
        x={x}
        y={y}
        width={170}
        height={88}
        rx={scales.corner(tokens.corner.cell)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <LocalCellValues {...{ cell, index, x, y, container, showLocalCounts }} />
      <ThresholdShutter
        cellId={cell.id}
        x={x}
        y={y}
        frame={frame}
        index={index}
        isSuppressed={
          cell.count !== null && cell.count > 0 && cell.count < minimum
        }
      />
    </g>
  );
}
