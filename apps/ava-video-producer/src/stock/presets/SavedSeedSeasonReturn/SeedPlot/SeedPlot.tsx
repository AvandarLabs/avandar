import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SEED_PLACES } from "../seedPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  /** The left end of the furrow, or nothing before it is drawn. */
  furrowX: number | undefined;
  /** How much of the stubble is left, from 0 to 1. */
  stubble: number;
};

const { floor } = SEED_PLACES;
const { left, right, top, bottom, end } = SEED_PLACES.bed;
const STUBBLE = [0, 1, 2, 3, 4]
  .map((index) => {
    return `M${left + 20 + index * 40} ${floor} v-16`;
  })
  .join(" ");

/**
 * The one bed of both seasons. The stubble of the last harvest goes while it
 * rests, and the furrow for the kept seed is drawn in the same soil.
 */
export function SeedPlot({
  accent,
  furrowX,
  stubble,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const quiet = useQuietLineColor({ accent, on: "surface" });
  return (
    <>
      <SteadyRect
        data-same-plot=""
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        rx={Math.min(scales.corner(corner.card), (bottom - top) / 2)}
        fill={color.surface}
        stroke={useQuietLineColor({ accent, on: "ground" })}
        strokeWidth={useCappedStroke("hairline")}
      />
      <g data-stubble="">
        <SteadyShape
          shape={{ kind: "path", d: STUBBLE }}
          profile={sketch.shape}
          fill="none"
          stroke={quiet}
          opacity={stubble}
          {...{ strokeWidth }}
        />
      </g>
      {furrowX === undefined ? undefined : (
        <g data-furrow="">
          <SteadyShape
            shape={{ kind: "line", x1: end, y1: floor, x2: furrowX, y2: floor }}
            profile={sketch.shape}
            stroke={accent}
            {...{ strokeWidth }}
          />
        </g>
      )}
    </>
  );
}
