import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GisBadgeNumber } from "./GisBadgeNumber";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  household: Input["households"][number];
  index: number;
  frame: number;
  isSelected: boolean;
  x: number;
  y: number;
  accent: string;
};
/** Household Badge for the authored scene. */
export function HouseholdBadge({
  household,
  index,
  frame,
  isSelected,
  x,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = 11;
  const strokeWidth = scales.stroke(tokens.stroke.default);
  return (
    <g
      data-household-marker={household.id}
      data-selected-household={
        isSelected && frame >= 108 ? household.id : undefined
      }
      transform={`translate(${x} ${y})`}
    >
      <SketchedShape
        shape={{ kind: "circle", cx: 0, cy: 0, r: radius }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={isSelected ? accent : tokens.color.inactive}
        strokeWidth={strokeWidth}
      />
      <GisBadgeNumber {...{ index, x, y, radius, strokeWidth }} />
    </g>
  );
}
