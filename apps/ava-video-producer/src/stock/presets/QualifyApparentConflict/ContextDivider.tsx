import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER_X } from "./conflictLayout.constants";
import { DIVIDER_CUE, DIVIDER_DRAWN_BY } from "./conflictSchedule";
import type { ConflictLayout } from "./useConflictLayout";
import type { ReactNode } from "react";

type Props = { frame: number; id: string; layout: ConflictLayout };

/** Half of what shows of the divider first, so its first frame shows. */
const FIRST_HALF = 8;
/** Room beside the divider for its width and a hand-drawn wobble. */
const MARGIN = 12;

/** Half the height that shows of the divider. */
function useShownHalf({
  frame,
  height,
}: Readonly<{ frame: number; height: number }>): number {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  return Motion.mix({
    t: getSteadyProgress({
      frame,
      from: DIVIDER_CUE - 1,
      to: DIVIDER_DRAWN_BY,
      easing,
    }),
    from: FIRST_HALF,
    to: height / 2,
  });
}

/**
 * The line between both panels. It opens from the middle, where the question
 * mark was. The whole line is always the same drawing behind a clip, so a
 * hand-drawn one does not wobble as it grows.
 */
export function ContextDivider({
  frame,
  id,
  layout: { panel, lineWidth },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { top, bottom } = panel;
  const half = useShownHalf({ frame, height: bottom - top });
  if (frame < DIVIDER_CUE) {
    return null;
  }
  const clipId = `${id}-divider`;
  return (
    <>
      <clipPath id={clipId}>
        <rect
          x={CENTER_X - MARGIN}
          y={(top + bottom) / 2 - half}
          width={2 * MARGIN}
          height={2 * half}
        />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <g data-context-divider="true">
          <SteadyShape
            shape={{
              kind: "line",
              x1: CENTER_X,
              y1: top,
              x2: CENTER_X,
              y2: bottom,
            }}
            profile={sketch.shape}
            stroke={color.line}
            strokeWidth={lineWidth}
          />
        </g>
      </g>
    </>
  );
}
