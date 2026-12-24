import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROWS } from "./rehearsalLayout.constants";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  sourceX: number;
  pointerX: number;
  accent: string;
};

/**
 * Where the first coupling turns. Each next one turns a step higher and a
 * step further left, so it goes around the ones before it.
 */
const TURN = { x: 366, y: 216, step: 6 };

/** The link from the source to an output that follows it. */
export function RehearsalCoupling({
  id,
  index,
  sourceX,
  pointerX,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const turnX = TURN.x - index * TURN.step;
  const turnY = TURN.y - index * TURN.step;
  const y = ROWS.firstOutput + index * ROWS.step;
  return (
    <g data-coupling-id={id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${sourceX} ${ROWS.source} V${turnY} H${turnX} V${y} H${pointerX}`,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeOpacity={atomic.opacity["24"]}
      />
    </g>
  );
}
