import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  translateRawPushdownSlot,
  translateWrappedPushdownSlot,
} from "./PredicatePushdownBoundaryTextGeometry";
import type { Input } from "./PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  slotPrefix: string;
  row: Input["rows"][number];
  x: number;
  y: number;
  source: boolean;
  accent: string;
  opacity?: number;
};
/** A stable authored row identity and signed value travel together. */
export function PushdownRow(props: Readonly<Props>): ReactNode {
  const { slotPrefix, row, x, y, source, accent, opacity = 1 } = props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "PredicatePushdownBoundary",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const idSlot = translateRawPushdownSlot(
    useStockRawTextSlot(`${slotPrefix}.id`),
    x,
    y - 5,
  );
  const valueSlot = translateWrappedPushdownSlot(
    useStockWrappedTextSlot(`${slotPrefix}.value`),
    x,
    y + 10,
  );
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
      <LiteralDataText slotContext={idSlot} value={row.id} x={x} y={y - 5} />
      <LabelSlots
        labels={[[String(row.value), x, y + 10, 316, 12, 1]]}
        slotContexts={[valueSlot]}
      />
    </g>
  );
}
