import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerCueProgress } from "../../GroupedValuePicker/getPickerCueProgress";
import { PickerFadeIn } from "../../GroupedValuePicker/PickerFadeIn";
import { usePickerStroke } from "../../GroupedValuePicker/usePickerStroke";
import { getPermissionTrace } from "../getPermissionTrace";
import { PERMISSION_CUES } from "../permissionCues.constants";
import { getPermissionLineY } from "../permissionLayout.constants";
import { BestGrants } from "./BestGrants";
import type { PermissionPlan } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  plan: PermissionPlan;
  frame: number;
  accent: string;
};

/** Frames of the line, as the theme's tempo scales them. */
const FRAMES = 14;
/** The heaviest line that keeps clear of what stands around it. */
const HEAVIEST = 3;

/** Marks every best grant and leads from them to the column of the ring. */
export function EffectiveTrace({
  plan,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = Math.min(usePickerStroke("default"), HEAVIEST);
  const y = getPermissionLineY(plan.effective);
  const line = { profile: sketch.shape, stroke: accent, strokeWidth };
  const stretches = getPermissionTrace(plan);
  const start = stretches[0]?.left ?? 0;
  const end = stretches.at(-1)?.right ?? 0;
  const { trace, traceLine, traceEnd } = PERMISSION_CUES;
  const progress = getPickerCueProgress({
    frame,
    cue: traceLine,
    frames: scale(FRAMES),
    last: traceEnd,
    easing: travel.easing,
  });
  const reached = start + (end - start) * progress;
  return (
    <PickerFadeIn frame={frame} cue={trace} last={traceLine} step="reveal">
      <BestGrants {...{ plan, y, line }} />
      {stretches.map(({ left, right }) => {
        return reached > left ? (
          <g key={left} data-trace={plan.effective}>
            <SteadyShape
              {...line}
              shape={{
                kind: "path",
                d: `M${left} ${y} H${Math.min(right, reached)}`,
              }}
            />
          </g>
        ) : undefined;
      })}
    </PickerFadeIn>
  );
}
