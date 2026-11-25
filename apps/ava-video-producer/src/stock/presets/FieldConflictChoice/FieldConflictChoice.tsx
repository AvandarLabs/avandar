import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConflictField } from "./ConflictField";
import { getFieldConflictTextSlots } from "./getFieldConflictTextSlots/getFieldConflictTextSlots";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";
/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & {
  input: Input;
};
/** Frames the whole record takes to fade in. */
const INTRO_FRAMES = 20;
function _getTitleSlot(
  slots: readonly TextSlot[],
): CheckedWrappedTextSlotContext {
  const titleSlot = getStockTextSlot(slots, "recordTitle");
  if (titleSlot.policy === "single-line") {
    throw new Error("Expected wrapped stock slot recordTitle");
  }
  return { ...titleSlot, checked: true };
}

function _getIntroOpacity(
  frame: number,
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>,
): number {
  return Motion.ramp({
    frame,
    at: 12,
    dur: motion.scale(INTRO_FRAMES),
    easing: motion.reveal.easing,
  });
}

/**
 * Authored source choices travel into result lanes without silent resolution.
 */
export function FieldConflictChoice({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getFieldConflictTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={_getIntroOpacity(frame, motion)}>
        <FitText
          slotContext={_getTitleSlot(slots)}
          text={input.recordTitle}
          x={44}
          y={52}
          width={872}
          fontSize={24}
          maxLines={2}
          breakLongWords
          normalizeWhitespace
        />
        {input.fields.map((field, index) => {
          return (
            <ConflictField
              key={field.id}
              frame={frame}
              accent={accent}
              input={input}
              field={field}
              index={index}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
