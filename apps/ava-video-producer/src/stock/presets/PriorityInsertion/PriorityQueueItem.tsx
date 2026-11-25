import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PriorityCheckedLabel } from "./PriorityCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  item: { id: string; label: string };
  slotId: string;
  x: number;
  y: number;
  accent: string;
  opacity: number;
  isIncoming?: boolean;
};
/** An authored queue item retains its identity as its whole slot moves. */
export function PriorityQueueItem({
  item,
  slotId,
  x,
  y,
  accent,
  opacity,
  isIncoming = false,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g opacity={opacity}>
      <StockRect
        data-queue-id={item.id}
        x={x}
        y={y}
        width={360}
        height={48}
        rx={scales.corner(6)}
        fill={tokens.color.surface}
        stroke={isIncoming ? accent : tokens.color.line}
      />
      <PriorityCheckedLabel
        slotId={slotId}
        x={x + 16}
        y={y + 19}
        color={isIncoming ? accent : tokens.color.text}
      />
    </g>
  );
}
