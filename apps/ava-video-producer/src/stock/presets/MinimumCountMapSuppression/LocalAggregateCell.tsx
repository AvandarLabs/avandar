import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LocalCountValue } from "./LocalCountValue";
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
  const labelSlot = useStockWrappedTextSlot(`cells.${index}.local.label`);
  const x = 40 + (index % 2) * 190;
  const y = 170 + Math.floor(index / 2) * 100;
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
      <LabelSlots
        labels={[[cell.label, x + 12, y + 20, 146, 12, 3]]}
        slotContexts={[labelSlot]}
      />
      {showLocalCounts && cell.count !== null ? (
        <LocalCountValue count={cell.count} index={index} x={x} y={y} />
      ) : undefined}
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
