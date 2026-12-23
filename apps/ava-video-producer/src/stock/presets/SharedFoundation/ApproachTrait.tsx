import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";
/** Inputs for ApproachTrait. */
type Props = {
  frame: number;
  approach: Input["approaches"][number];
  index: number;
  x: number;
  bounds: StockTextRectangle;
  showTrait: boolean;
};
/** A distinguishing trait stays attached to its approach during the reveal. */
export function ApproachTrait({
  frame,
  approach,
  index,
  x,
  bounds,
  showTrait,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      <g
        {...{ [`data-trait-${index}`]: true }}
        opacity={showTrait ? 1 : 1 - motion.ramp(frame, 96, motion.scale(24))}
      >
        <FitText
          text={approach.distinction}
          fit={{
            slotId: `approaches.${index}.distinction`,
            fieldPath: ["approaches", index, "distinction"],
            bounds,
          }}
          x={x + 180}
          y={285}
          width={320}
          fontSize={16}
          maxLines={3}
          anchor="middle"
          color={tokens.color.textMuted}
          breakLongWords
          normalizeWhitespace
        />
      </g>
    </>
  );
}
