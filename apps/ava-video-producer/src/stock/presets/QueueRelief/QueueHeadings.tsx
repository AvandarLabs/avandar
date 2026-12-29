import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./QueueRelief.schema";
import type { ReactNode } from "react";
/** Inputs for QueueHeadings. */
type Props = { frame: number; input: Input };
/** Queue, completion and expansion captions label their respective regions. */
export function QueueHeadings({ frame, input }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      <g opacity={motion.ramp(frame, 54, motion.hero)}>
        <FitText
          fit={{
            slotId: "capacityChangeLabel",
            fieldPath: ["capacityChangeLabel"],
          }}
          text={input.capacityChangeLabel}
          x={44}
          y={50}
          width={872}
          fontSize={24}
          maxLines={2}
          breakLongWords
          normalizeWhitespace
        />
      </g>
      <FitText
        fit={{ slotId: "queueLabel", fieldPath: ["queueLabel"] }}
        text={input.queueLabel}
        x={44}
        y={105}
        width={276}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        fit={{ slotId: "completionLabel", fieldPath: ["completionLabel"] }}
        text={input.completionLabel}
        x={648}
        y={105}
        width={276}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
