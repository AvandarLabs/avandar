import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GUIDES_END } from "./getWidgetRectFromInput";
import type { Input } from "./DashboardSlotAssembly.schema";
import type { ReactNode } from "react";

type Props = {
  layout: Input["layout"];
  frame: number;
  accent: string;
};
/** Alignment extends from the featured slot, then withdraws after docking. */
export function DashboardGuides({
  layout,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const progress = getSteadyProgress({
    frame,
    from: 44,
    to: 44 + Math.max(1, Math.min(28, motion.scale(22))),
    easing: motion.reveal.easing,
  });
  const guide =
    layout === "feature-left"
      ? { x1: 426, x2: 426, y1: 132, y2: 132 + 444 * progress }
      : { x1: 24, x2: 24 + 912 * progress, y1: 336, y2: 336 };
  const opacity =
    1 -
    getSteadyProgress({
      frame,
      from: 111,
      to: GUIDES_END,
      easing: motion.exit.easing,
    });
  return (
    <g data-alignment-guides="temporary" opacity={opacity}>
      <SteadyShape
        shape={{ kind: "line", ...guide }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={Math.min(2, scales.stroke(tokens.stroke.hairline))}
        strokeDasharray={atomic.dash.boundary.join(" ")}
      />
    </g>
  );
}
