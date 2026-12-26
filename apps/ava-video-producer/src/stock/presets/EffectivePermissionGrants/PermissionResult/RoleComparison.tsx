import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPermissionLineY } from "../getPermissionLineY";
import { PERMISSION_CUES } from "../permissionCues.constants";
import {
  PERMISSION_REQUIRED,
  PERMISSION_RESULT,
} from "../permissionLayout.constants";
import type { PermissionPlan } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = Pick<PermissionPlan, "effective" | "required"> & {
  frame: number;
};

/** The heaviest line that keeps its corner clear. */
const HEAVIEST = 3;
/** The room between the line and what it joins. */
const CLEAR = 4;

/** One line from the resting ring to the mark of the required role. */
export function RoleComparison({
  effective,
  required,
  frame,
}: Readonly<Props>): ReactNode {
  const { sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  const left = PERMISSION_RESULT.x + PERMISSION_RESULT.radius + CLEAR;
  const right = PERMISSION_REQUIRED.left - CLEAR;
  const [fromY, toY] = [effective, required].map(getPermissionLineY);
  return (
    <CueFadeIn
      data-comparison={required}
      frame={frame}
      cue={PERMISSION_CUES.compare}
      last={PERMISSION_CUES.compareEnd}
      step="reveal"
    >
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${fromY} H${(left + right) / 2} V${toY} H${right}`,
        }}
        profile={sketch.shape}
        stroke={text.graphic.data.color}
        strokeWidth={strokeWidth}
      />
    </CueFadeIn>
  );
}
