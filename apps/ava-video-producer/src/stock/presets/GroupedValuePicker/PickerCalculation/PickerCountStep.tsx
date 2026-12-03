import { Motion } from "../../../../motion";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/** Renders one checked count-step chip beneath a participating copy card. */
export function PickerCountStep({
  index,
  frame,
  motion,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`calculation.countSteps.${index}`);
  return (
    <g
      opacity={Motion.ramp({
        frame,
        at: 94,
        dur: motion.chip,
        easing: motion.reveal.easing,
      })}
    >
      <LabelSlots
        labels={[["↦ 1", 56 + index * 144, 402, 128, 12, 1]]}
        slotContexts={[slot]}
      />
    </g>
  );
}
