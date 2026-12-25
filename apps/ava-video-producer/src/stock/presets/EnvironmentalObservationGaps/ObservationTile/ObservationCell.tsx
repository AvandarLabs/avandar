import { normalizeFiniteRange } from "../../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ObservationLayoutCell } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  cell: ObservationLayoutCell;
  metric: Input["metric"];
  accent: string;
  patternId: string;
};

/** The tint of the weakest reading, and how much the strongest one adds. */
const TINT = { floor: 0.12, range: 0.36 };

/** One cell: tinted by its reading, or hatched as long as it has none. */
export function ObservationCell({
  cell: { id, value, x, y, width, height },
  metric: { minimum: min, maximum: max },
  accent,
  patternId,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const paint =
    value === null
      ? { fill: `url(#${patternId})`, "data-missing-cell": id }
      : {
          fill: accent,
          fillOpacity: scales.wash(
            TINT.floor + TINT.range * normalizeFiniteRange({ value, min, max }),
          ),
        };
  return (
    <>
      <rect data-cell-area {...{ x, y, width, height, ...paint }} />
      <SteadyRect
        {...{ x, y, width, height, strokeWidth }}
        fill="none"
        stroke={color.line}
      />
    </>
  );
}
