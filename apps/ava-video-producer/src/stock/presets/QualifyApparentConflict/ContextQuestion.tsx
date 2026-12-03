import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConflictQuestionMark } from "./ConflictQuestionMark";
import type { Props } from "./QualifyApparentConflict";
import type { ReactNode } from "react";
/** The opening question holds between the two apparently conflicting claims. */
export function ContextQuestion({ frame, input }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const resolution = motion.ramp(frame, 96, motion.scale(24));
  const openingSlot = useStockWrappedTextSlot("openingLabel");
  return (
    <>
      <g
        opacity={
          motion.ramp(frame, 12, motion.hero) *
          (1 - motion.ramp(frame, 84, motion.hero))
        }
      >
        <FitText
          slotContext={openingSlot}
          text={input.openingLabel}
          x={480}
          y={66}
          width={840}
          fontSize={20}
          maxLines={2}
          anchor="middle"
          breakLongWords
          normalizeWhitespace
        />
      </g>
      <ConflictQuestionMark opacity={1 - resolution} />
    </>
  );
}
