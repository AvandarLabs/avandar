import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  text: string;
};

/** Renders the checked unmatched-tray heading when the tray is enabled. */
export function JoinUnmatchedHeading({
  frame,
  text,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slot = useStockWrappedTextSlot("labels.unmatched");
  return (
    <g
      opacity={Motion.ramp({
        frame,
        at: 90,
        dur: motion.hero,
        easing: motion.reveal.easing,
      })}
    >
      <FitText
        slotContext={slot}
        text={text}
        x={44}
        y={438}
        width={872}
        fontSize={14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
