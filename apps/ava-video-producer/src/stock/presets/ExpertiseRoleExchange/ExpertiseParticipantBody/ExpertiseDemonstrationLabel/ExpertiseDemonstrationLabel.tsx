import { DEMONSTRATE_CUE } from "../../exchangeTiming";
import { ExpertiseCheckedText } from "../../ExpertiseCheckedText";
import type { GraphicThemeHooks } from "../../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  frame: number;
  index: number;
  isExpert: boolean;
};
/** Identifies the active demonstration or learning role. */
export function ExpertiseDemonstrationLabel({
  motion,
  frame,
  index,
  isExpert,
}: Readonly<Props>): ReactNode {
  const roleKey = isExpert ? "demonstrates" : "learns";
  return (
    <>
      <g opacity={motion.reveal(frame, DEMONSTRATE_CUE)}>
        <g>
          <ExpertiseCheckedText slotId={`people.${index}.${roleKey}`} />
        </g>
      </g>
    </>
  );
}
