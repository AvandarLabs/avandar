import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMapPointFromPosition, MAP } from "./mapPlaces";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  location: Input["locations"][number];
  /** How much of its radius it has. */
  progress: number;
  isFocused: boolean;
  accent: string;
};

/**
 * Everywhere a record may lie, around the point given for it. The circles of
 * the other records are thinner and fainter than the one that is explained.
 */
export function FootprintCircle({
  location: { id, x, y, radius },
  progress,
  isFocused,
  accent,
}: Readonly<Props>): ReactNode {
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke(isFocused ? "default" : "hairline");
  const [cx, cy] = getMapPointFromPosition([x, y]);
  const r = radius * MAP.unit * progress;
  return r === 0 ? undefined : (
    <g opacity={isFocused ? 1 : alpha.dimmed}>
      <circle
        data-footprint={id}
        {...{ cx, cy, r }}
        fill={accent}
        fillOpacity={wash(isFocused ? alpha.tint : alpha.wash)}
      />
      <g data-footprint={id}>
        <SteadyShape
          shape={{ kind: "circle", cx, cy, r }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}
