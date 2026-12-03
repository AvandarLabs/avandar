import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getQueueItemLayoutFromInputAndFrame } from "./getQueueItemLayoutFromInputAndFrame";
import { QueueGeometry } from "./QueueGeometry";
import { QueueItemLabel } from "./QueueItemLabel";
import type { Input } from "./QueueRelief.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  item: Input["items"][number];
  index: number;
  frame: number;
  accent: string;
};
/** Every supplied item has one persistent, independently seekable token. */
export function QueueItem({
  input,
  item,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, state, serviceSlot, opacity } =
    getQueueItemLayoutFromInputAndFrame({ motion, input, index, frame });
  return (
    <g opacity={opacity}>
      <StockRect
        data-item-id={item.id}
        data-state={state}
        data-service-slot={serviceSlot}
        x={x}
        y={y}
        width={QueueGeometry.item.width}
        height={QueueGeometry.item.height}
        rx={scales.corner(QueueGeometry.item.radius)}
        fill={tokens.color.elevated}
        stroke={state === "completed" ? accent : tokens.color.line}
      />
      <circle cx={x + 10} cy={y + 10} r={3} fill={accent} />
      {input.showItemLabels ? (
        <QueueItemLabel index={index} x={x} y={y} />
      ) : undefined}
    </g>
  );
}
