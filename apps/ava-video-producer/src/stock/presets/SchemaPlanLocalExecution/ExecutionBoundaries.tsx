import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useLocalDeviceFrame } from "./useLocalDeviceFrame";
import type { ReactNode } from "react";
/**
 * Stable device and planner boundaries separate retained rows from messages.
 */
export function ExecutionBoundaries(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const local = useLocalDeviceFrame();
  return (
    <g>
      <StockRect
        data-local-boundary="true"
        x={local.x}
        y={local.y}
        width={local.width}
        height={local.height}
        rx={local.rx}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={local.strokeWidth}
      />
      <StockRect
        data-remote-boundary="true"
        x={618}
        y={95}
        width={310}
        height={455}
        rx={scales.corner(tokens.corner.panel)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M594 90 V552" }}
        profile={tokens.sketch.shape}
        data-network-boundary="true"
        stroke={tokens.color.inactive}
        strokeDasharray={atomic.dash.long.join(" ")}
      />
    </g>
  );
}
