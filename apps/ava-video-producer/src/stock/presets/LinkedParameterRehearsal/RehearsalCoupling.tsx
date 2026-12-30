import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROWS, TURN } from "./rehearsalLayout.constants";
import type { CouplingGap } from "./getCouplingGapsFromRows";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  sourceX: number;
  pointerX: number;
  accent: string;
  /** Where it opens for a rule, from the top. */
  gaps: readonly CouplingGap[];
};

/** The link from the source to an output that follows it. */
export function RehearsalCoupling({
  id,
  index,
  sourceX,
  pointerX,
  accent,
  gaps,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const turnX = TURN.x - index * TURN.step;
  const turnY = TURN.y - index * TURN.step;
  const y = ROWS.firstOutput + index * ROWS.step;
  const wayDown = gaps
    .map(({ top, bottom }) => {
      return `V${top} M${turnX} ${bottom} `;
    })
    .join("");
  return (
    <g data-coupling-id={id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${sourceX} ${ROWS.source} V${turnY} H${turnX} ${wayDown}V${y} H${pointerX}`,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeOpacity={atomic.opacity["24"]}
      />
    </g>
  );
}
