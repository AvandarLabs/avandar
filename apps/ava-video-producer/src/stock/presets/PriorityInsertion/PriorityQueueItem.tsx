import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  item: { id: string; label: string };
  x: number;
  y: number;
  accent: string;
  opacity: number;
  isIncoming?: boolean;
  fieldPath: ReadonlyArray<string | number>;
};
/** An authored queue item retains its identity as its whole slot moves. */
export function PriorityQueueItem(props: Readonly<Props>): ReactNode {
  const { item, x, y, accent, opacity, isIncoming = false, fieldPath } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(6);
  return (
    <g opacity={opacity}>
      <StockRect
        data-queue-id={item.id}
        x={x}
        y={y}
        width={360}
        height={48}
        rx={radius}
        fill={tokens.color.surface}
        stroke={isIncoming ? accent : tokens.color.line}
      />
      <FitText
        fit={{
          slotId: fieldPath.join("."),
          fieldPath,
          container: {
            left: x,
            top: y,
            width: 360,
            height: 48,
            radius,
            stroke: 0.5,
          },
        }}
        text={item.label}
        x={x + 16}
        y={y + 19}
        width={328}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
        color={isIncoming ? accent : tokens.color.text}
      />
    </g>
  );
}
