import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CenteredLabel } from "./CenteredLabel";
import { getChipSizeFromText } from "./getChipSizeFromText";
import { CHIP } from "./networkPlaces.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** Its middle. */
  x: number;
  y: number;
  accent: string;
  fit: TextFitHint;
  [data: `data-${string}`]: number | undefined;
};

/**
 * The cost of a road or the key to it. The frame tells it from the number of a
 * stop, which stands free.
 */
export function RoadChip({
  text,
  x,
  y,
  accent,
  fit,
  ...data
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = Math.min(useCappedStroke("hairline"), CHIP.line);
  const corner = GraphicThemeHooks.useGraphicShapeScales().corner;
  const { halfWidth, halfHeight } = getChipSizeFromText(text);
  return (
    <g {...data}>
      <SteadyRect
        x={x - halfWidth}
        y={y - halfHeight}
        width={2 * halfWidth}
        height={2 * halfHeight}
        rx={Math.min(corner(CHIP.corner), halfHeight)}
        fill="none"
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
      <CenteredLabel
        {...{ text, x, y, fit }}
        halfWidth={halfWidth - 1}
        halfHeight={halfHeight}
      />
    </g>
  );
}
