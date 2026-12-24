import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PERMISSION_LINES,
  PERMISSION_RESULT,
} from "../permissionLayout.constants";
import { useRingY } from "./useRingY";
import type { PermissionPlan } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = Pick<PermissionPlan, "effective"> & {
  frame: number;
  accent: string;
};

/**
 * The ring of the effective role. It waits apart from the lines, comes to the
 * lowest one, on which nothing is granted, and climbs to the best role.
 */
export function EffectiveRing({
  effective,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const [ring, thin] = [
    useCappedStroke("emphasis"),
    useCappedStroke("hairline"),
  ];
  const { x, waiting, radius } = PERMISSION_RESULT;
  const cy = useRingY({ effective, frame });
  const quiet = {
    profile: sketch.shape,
    stroke: color.line,
    strokeWidth: thin,
  };
  return (
    <>
      <SteadyShape
        {...quiet}
        shape={{
          kind: "path",
          d: `M${x} ${waiting - radius} V${PERMISSION_LINES.highest}`,
        }}
      />
      <SteadyShape
        {...quiet}
        shape={{ kind: "circle", cx: x, cy: waiting, r: radius }}
        strokeDasharray={atomic.dash.medium.join(" ")}
      />
      <g data-result-marker="true">
        <SteadyShape
          shape={{ kind: "circle", cx: x, cy, r: radius }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={ring}
          fill={color.ground}
        />
      </g>
    </>
  );
}
