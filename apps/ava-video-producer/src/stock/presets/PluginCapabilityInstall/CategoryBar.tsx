import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CountedSegments } from "./CountedSegments";
import { TALLIES } from "./installPlaces";
import type { ReactNode } from "react";

type Props = {
  categoryId: string;
  ids: readonly string[];
  middle: number;
  accent: string;
};

/** The accent tint of a category bar, before the theme's tint strength. */
const BAR_TINT = 0.18;

/** A track as long as eight rows, with one segment for each row counted. */
export function CategoryBar({
  categoryId,
  ids,
  middle,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { trackX, trackHeight, unit, mostRecords } = TALLIES;
  const y = middle - trackHeight / 2;
  return (
    <g>
      <rect
        data-category-bar={categoryId}
        x={trackX}
        y={y}
        width={ids.length * unit}
        height={trackHeight}
        fill={accent}
        fillOpacity={scales.wash(BAR_TINT)}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${trackX} ${y + trackHeight} h${mostRecords * unit}`,
        }}
        profile={sketch.shape}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
      <CountedSegments {...{ ids, y, accent }} />
    </g>
  );
}
