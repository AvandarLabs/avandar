import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LUNCH_PLACES } from "./lunchPlaces.constants";
import type { ReactNode } from "react";

type Props = { accent: string; componentId: string; height: number; x: number };

/** The frame around the row of the plan that is being served. */
export function ServingFrame({
  accent,
  componentId,
  height,
  x,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { plan } = LUNCH_PLACES;
  return (
    <g data-serving-now={componentId}>
      <SteadyRect
        {...{ x, y: plan.y, width: plan.width }}
        height={Math.min(height, plan.height)}
        rx={scales.corner(8)}
        fill="none"
        stroke={accent}
        strokeWidth={Math.min(useCappedStroke("default"), 3)}
      />
    </g>
  );
}
