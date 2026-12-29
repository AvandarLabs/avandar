import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PERMISSION_SLOTS } from "../permissionLayout.constants";
import type { ReactNode } from "react";

type Props = { accent: string; strokeWidth: number };

/** Takes the place of a full disc: only its quiet edge is left. */
export function GrantEmptyDisc({
  accent,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { color, alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { radius } = PERMISSION_SLOTS;
  return (
    <>
      <circle r={radius + 1} fill={color.ground} />
      <SteadyShape
        shape={{ kind: "circle", cx: 0, cy: 0, r: radius - 1 }}
        profile={sketch.shape}
        stroke={accent}
        strokeOpacity={alpha.guide}
        strokeWidth={strokeWidth}
      />
    </>
  );
}
