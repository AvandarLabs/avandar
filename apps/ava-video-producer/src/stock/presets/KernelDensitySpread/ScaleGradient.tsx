import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getScaleOpacityFromIntensity } from "./getScaleOpacityFromIntensity";
import type { ReactNode } from "react";

/**
 * The colors of the scale, by the rule that colors the cells. A theme with
 * strong washes reaches the full color before the end, and so does the scale.
 */
export function ScaleGradient({
  id,
  accent,
}: Readonly<{ id: string; accent: string }>): ReactNode {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const fullAt = 1 / Math.max(1, alpha.washScale);
  return (
    <defs>
      <linearGradient id={id}>
        {[...new Set([0, fullAt, 1])].map((share) => {
          const opacity = getScaleOpacityFromIntensity({
            intensity: share,
            legendMaximum: 1,
            wash,
          });
          return (
            <stop
              key={share}
              offset={`${share * 100}%`}
              stopColor={accent}
              stopOpacity={opacity}
            />
          );
        })}
      </linearGradient>
    </defs>
  );
}
