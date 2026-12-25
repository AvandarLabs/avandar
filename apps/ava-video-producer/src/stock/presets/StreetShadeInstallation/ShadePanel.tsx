import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHADE_PLACES } from "./getShadeLayoutFromInput";
import { SHADE_CUES } from "./shadeCues.constants";
import type { ReactNode } from "react";

type Props = { frame: number; bottom: number; hasTotal: boolean };

const { left, right, top } = SHADE_PLACES.panel;
const TOTAL_HEIGHT = 40;

/** One box around all sites, with a line over what they add up to. */
export function ShadePanel({
  frame,
  bottom,
  hasTotal,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const height = bottom - top + (hasTotal ? TOTAL_HEIGHT : 0);
  const { total: cue, settled: last } = SHADE_CUES;
  return (
    <>
      <g data-panel>
        <SteadyRect
          {...{ x: left, y: top, width: right - left, height, strokeWidth }}
          fill="none"
          stroke={color.line}
        />
      </g>
      {hasTotal ? (
        <CueFadeIn {...{ frame, cue, last }} step="press">
          <SteadyShape
            shape={{
              kind: "path",
              d: `M${left + 12} ${bottom} H${right - 12}`,
            }}
            profile={sketch.shape}
            stroke={color.line}
            strokeWidth={strokeWidth}
          />
        </CueFadeIn>
      ) : undefined}
    </>
  );
}
