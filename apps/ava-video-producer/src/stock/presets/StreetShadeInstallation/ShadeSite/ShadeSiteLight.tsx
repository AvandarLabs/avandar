import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { SHADE_CUES } from "../shadeCues.constants";
import type { ReactNode } from "react";

type Props = { index: number; y: number; frame: number; accent: string };

const { x, width, height } = SHADE_PLACES.bar;
/** How far the outline stands off the bar. */
const OFFSET = 1;

/** The outline of a site that gets an installation, until it is in place. */
export function ShadeSiteLight({
  index,
  y,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().reveal;
  const strokeWidth = useCappedStroke("emphasis");
  const { sites, lit, grown, total } = SHADE_CUES;
  const opacity =
    getSteadyProgress({ frame, from: sites - 0.25, to: lit, easing }) *
    (1 - getSteadyProgress({ frame, from: grown, to: total - 1, easing }));
  return opacity <= 0 ? undefined : (
    <g data-site-light={index} opacity={opacity}>
      <SteadyRect
        x={x - OFFSET}
        y={y - OFFSET}
        width={width + 2 * OFFSET}
        height={height + 2 * OFFSET}
        fill="none"
        stroke={accent}
        strokeWidth={Math.min(strokeWidth, 2 * OFFSET + 1)}
      />
    </g>
  );
}
