import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import {
  createSupportBubbleBox,
  createSupportBubbleLabelProps,
} from "./createSupportBubbleBox";
import { SupportRequestCopy } from "./SupportRequestCopy";
import { useSupportWordsPresentation } from "./useSupportWordsPresentation";
import type { Input } from "../SupportRequestResponse.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Exact authored words stay distinct from the structured response state. */
export function SupportWords({ input, frame }: Readonly<Props>): ReactNode {
  const presentation = useSupportWordsPresentation({ input, frame });
  const { motion, scales, tokens } = presentation;
  const container = createSupportBubbleBox({
    left: 510,
    radius: scales.corner(tokens.corner.panel),
  });
  return (
    <g>
      <SupportRequestCopy {...presentation} />
      <g
        data-response-copy="true"
        opacity={motion.ramp(frame, 43, motion.scale(20))}
      >
        <StockRect
          x={container.left}
          y={container.top}
          width={container.width}
          height={container.height}
          rx={container.radius}
          fill={tokens.color.surface}
          stroke={tokens.color.accentAlt}
        />
        <SketchedShape
          shape={{ kind: "path", d: "M640 181 l15 18 l15 -18" }}
          profile={tokens.sketch.shape}
          data-response-tail="true"
          fill={tokens.color.surface}
          stroke={tokens.color.accentAlt}
        />
        <LabelSlots
          {...createSupportBubbleLabelProps({
            text: input.response.text,
            container,
            fieldPath: ["response", "text"],
          })}
        />
      </g>
    </g>
  );
}
