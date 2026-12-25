import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  /** The first baseline of the words it stands in front of. */
  baseline: number;
  accent: string;
  /** The hatch of cells without a reading. Without one it shows a tint. */
  patternId?: string;
};

const SIZE = 14;
/** The tint of a reading in the middle of the range. */
const TINT = 0.3;

/** A small sample of a tinted or a hatched cell. */
export function ObservationKey({
  x,
  baseline,
  accent,
  patternId,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(useCappedStroke("hairline"), 2);
  const place = { x, y: baseline - 12, width: SIZE, height: SIZE };
  return (
    <g data-key>
      <rect
        {...place}
        fill={patternId ? `url(#${patternId})` : accent}
        fillOpacity={patternId ? undefined : scales.wash(TINT)}
      />
      <SteadyRect
        {...{ ...place, strokeWidth }}
        fill="none"
        stroke={color.line}
      />
    </g>
  );
}
