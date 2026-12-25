import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExecutionRoutes } from "./ExecutionRoutes";
import { PLAN_PANELS } from "./planLayout.constants";
import type { ReactNode } from "react";

type Props = { accent: string };

/** The device, the planner, and the border with a way each way between them. */
export function ExecutionBoundaries({ accent }: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = useCappedStroke("hairline");
  const strokeWidth = useCappedStroke("default");
  const borderColor = useQuietLineColor({ accent, on: "ground" });
  const panel = {
    rx: scales.corner(corner.panel),
    fill: color.surface,
    stroke: color.line,
  };
  return (
    <g>
      <SteadyRect
        data-local-boundary="true"
        {...PLAN_PANELS.local}
        {...panel}
        strokeWidth={strokeWidth}
      />
      <SteadyRect
        data-remote-boundary="true"
        {...PLAN_PANELS.remote}
        {...panel}
        strokeWidth={hairline}
      />
      <g data-network-boundary="true">
        <SteadyShape
          shape={{ kind: "path", d: "M594 90 V552" }}
          profile={sketch.shape}
          stroke={borderColor}
          strokeWidth={hairline}
          strokeDasharray={atomic.dash.long.join(" ")}
        />
      </g>
      <ExecutionRoutes accent={accent} />
    </g>
  );
}
