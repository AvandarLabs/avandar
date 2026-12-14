import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PushdownRowLabels } from "./PushdownRowLabels";
import type { Input } from "./PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  x: number;
  y: number;
  source: boolean;
  rowIndex: number;
  accent: string;
  opacity?: number;
};
function _getRowContainer({
  x,
  y,
  radius,
  stroke,
}: Readonly<RowContainerOptions>) {
  return { left: x - 8, top: y - 18, width: 332, height: 32, radius, stroke };
}

/** A stable authored row identity and signed value travel together. */
export function PushdownRow(props: Readonly<Props>): ReactNode {
  const { row, x, y, source, rowIndex, accent, opacity = 1 } = props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "PredicatePushdownBoundary",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const rowSlot = source
    ? "sourceRows." + rowIndex
    : "transferRows." + rowIndex;
  const container = _getRowContainer({
    x,
    y,
    radius: scales.corner(style.rowRadius),
    stroke: scales.stroke(style.rowStrokeWidth) / 2,
  });
  return (
    <g
      data-source-row={source ? row.id : undefined}
      data-transfer-row={source ? undefined : row.id}
      data-x={x}
      data-y={y}
      data-value={row.value}
      opacity={opacity}
    >
      <StockRect
        x={x - 8}
        y={y - 18}
        width={332}
        height={32}
        rx={scales.corner(style.rowRadius)}
        fill={color.surface}
        stroke={source ? color.line : accent}
        strokeWidth={scales.stroke(style.rowStrokeWidth)}
      />
      <PushdownRowLabels {...{ row, rowSlot, rowIndex, x, y, container }} />
    </g>
  );
}

type RowContainerOptions = {
  x: number;
  y: number;
  radius: number;
  stroke: number;
};
