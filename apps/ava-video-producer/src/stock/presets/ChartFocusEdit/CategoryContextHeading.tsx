import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RefinementMotion } from "./RefinementMotion";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  input: Input;
  y: number;
  frame: number;
  accent: string;
};
/** Both focus-bearing treatments place context beside the selected mark. */
export function CategoryContextHeading(props: Readonly<Props>): ReactNode {
  const { category, index, input, y, frame, accent } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slot = useStockWrappedTextSlot(`categories.${index}.contextHeading`);
  const direct = input.treatment === "both";
  // Beside direct labels, the context fades in over the refinement's last
  // whip.
  const opacity = direct
    ? Motion.ramp({
        frame,
        at: RefinementMotion.getRefinementEndFromMotion(motion) - motion.whip,
        dur: motion.whip,
        easing: motion.travel.easing,
      })
    : RefinementMotion.getRefinementFromFrame({ frame, motion });
  return (
    <g data-context={category.id} opacity={opacity}>
      <FitText
        slotContext={slot}
        text={input.headings.after}
        x={344}
        y={y - 12}
        width={520}
        fontSize={14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
        color={accent}
      />
    </g>
  );
}
