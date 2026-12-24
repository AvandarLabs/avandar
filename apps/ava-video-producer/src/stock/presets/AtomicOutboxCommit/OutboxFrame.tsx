import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OUTBOX_FRAME } from "./outboxLayout.constants";
import type { ReactNode } from "react";

/** Where the line between the halves starts and ends. */
const MIDDLE = { top: 160, bottom: 454 };

/** One frame around both halves, and the line between them. */
export function OutboxFrame(): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { left, top, width, height, middle } = OUTBOX_FRAME;
  return (
    <>
      <SteadyRect
        x={left}
        y={top}
        width={width}
        height={height}
        rx={scales.corner(corner.cell)}
        fill="none"
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${middle} ${MIDDLE.top} V${MIDDLE.bottom}`,
        }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={strokeWidth}
        strokeDasharray={atomic.dash.boundary.join(" ")}
      />
    </>
  );
}
