import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./QueueRelief.schema";
import type { ReactNode } from "react";
/** Inputs for QueueHeadings. */
type Props = { frame: number; input: Input };
/** Queue, completion and expansion captions label their respective regions. */
export function QueueHeadings({ frame, input }: Readonly<Props>): ReactNode {
  const capacity = useStockWrappedTextSlot("capacityChangeLabel");
  const queue = useStockWrappedTextSlot("queueLabel");
  const completion = useStockWrappedTextSlot("completionLabel");
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      <g opacity={motion.ramp(frame, 54, motion.hero)}>
        <FitText
          slotContext={capacity}
          text={input.capacityChangeLabel}
          x={capacity.x}
          y={capacity.y}
          width={capacity.width}
          fontSize={24}
          maxLines={capacity.maxLines}
          breakLongWords
          normalizeWhitespace
        />
      </g>
      <FitText
        slotContext={queue}
        text={input.queueLabel}
        x={queue.x}
        y={queue.y}
        width={queue.width}
        fontSize={14}
        maxLines={queue.maxLines}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        slotContext={completion}
        text={input.completionLabel}
        x={completion.x}
        y={completion.y}
        width={completion.width}
        fontSize={14}
        maxLines={completion.maxLines}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
