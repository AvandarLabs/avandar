import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useArgumentTextSlot } from "./ArgumentTextSlotsContext";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Props } from "./ArgumentBridge";
import type { ReactNode } from "react";
/** Connective language follows the separately readable authored premises. */
export function ArgumentConnector({
  frame,
  input,
}: Readonly<Props>): ReactNode {
  const slot = useArgumentTextSlot("connectorText");
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      <g
        data-connector="true"
        opacity={Motion.ramp({
          frame,
          at: 60,
          dur: motion.hero,
          easing: motion.reveal.easing,
        })}
      >
        <FitText
          slotContext={slot}
          text={input.connectorText}
          x={slot.x}
          y={slot.y}
          width={slot.width}
          fontSize={slot.fontSize as FitTextSize}
          maxLines={slot.maxLines}
          color={tokens.color.positive}
          anchor="middle"
          breakLongWords
          normalizeWhitespace
        />
      </g>
    </>
  );
}
