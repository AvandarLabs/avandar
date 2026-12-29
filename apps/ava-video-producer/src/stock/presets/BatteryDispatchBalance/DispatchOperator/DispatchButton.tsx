import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RoutePoint } from "../batteryRoute/getRouteShapeFromPoints/getRouteShapeFromPoints";
import type { ReactNode } from "react";

type Props = { position: RoutePoint; isPressed: boolean; accent: string };

const RADIUS = 9;

/** The control that lets energy out. It lights under the operator's hand. */
export function DispatchButton({
  position: { x, y },
  isPressed,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <circle
        data-dispatch-button={isPressed ? "pressed" : "ready"}
        cx={x}
        cy={y}
        r={RADIUS}
        fill={accent}
        fillOpacity={atomic.opacity[isPressed ? "80" : "20"]}
      />
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.outline)}
      />
    </g>
  );
}
