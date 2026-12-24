import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIRST_LENGTH } from "./argumentLayout.constants";
import { POSTS_UP_BY, RAIL_CUE } from "./argumentSchedule";
import { UprightLine } from "./UprightLine";
import type { ArgumentLayout } from "./useArgumentLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  id: string;
  accent: string;
  /** The reason it carries. */
  premiseId: string;
  x: number;
  layout: ArgumentLayout;
};

/** One reason's own post, which rises from its card and ends at the rail. */
export function SupportPost({
  frame,
  id,
  accent,
  premiseId,
  x,
  layout,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  if (frame < RAIL_CUE) {
    return null;
  }
  return (
    <g data-individual-support={premiseId}>
      <UprightLine
        id={id}
        accent={accent}
        x={x}
        bottom={layout.cardTop}
        top={layout.railY}
        width={layout.lineWidth}
        firstLength={FIRST_LENGTH}
        progress={getSteadyProgress({
          frame,
          from: RAIL_CUE - 1,
          to: POSTS_UP_BY,
          easing,
        })}
        isSuggested={false}
      />
    </g>
  );
}
