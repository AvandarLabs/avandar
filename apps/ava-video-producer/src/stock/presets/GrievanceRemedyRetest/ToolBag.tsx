import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAG } from "./remedyLayout.constants";
import type { ReactNode } from "react";

const SIZE = { width: 32, height: 32 };

/** The worker's bag. The old part goes into it and the new one comes out. */
export function ToolBag(): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const left = BAG.x - SIZE.width / 2;
  const top = BAG.y - SIZE.height / 2;
  return (
    <g data-tool-bag="worker">
      <SteadyRect
        x={left}
        y={top}
        {...SIZE}
        rx={scales.corner(4)}
        fill={color.surface}
        stroke={color.accentAlt}
        strokeWidth={strokeWidth}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left + 9} ${top} V${top - 8} H${left + 23} V${top}`,
        }}
        profile={sketch.shape}
        stroke={color.accentAlt}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
