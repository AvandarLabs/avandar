import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getContrastAlternativePose } from "../getContrastAlternativePose";
import { AlternativePanel } from "./AlternativePanel";
import { type Props } from "./ContrastAlternativeShared.types";
import type { ReactNode } from "react";
/** Equal halves slide apart while their labels keep the same fixed size. */
export function ContrastAlternative({
  frame,
  accent,
  alternative,
  index,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { opacity, leftSlide, rightSlide } = getContrastAlternativePose(
    frame,
    motion,
  );
  return (
    <g
      data-alternative={alternative.id}
      opacity={opacity}
      transform={`translate(${index ? rightSlide : leftSlide} 0)`}
    >
      <AlternativePanel
        alternative={alternative}
        index={index}
        accent={accent}
      />
    </g>
  );
}
