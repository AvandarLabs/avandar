import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLEANUP_ROW_GRID, RAIL_CUE, TITLE_CUE } from "./getCleanupEditSpan";
import type { Props as CellNormalizationProps } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { ReactNode } from "react";

type Props = Pick<CellNormalizationProps, "frame" | "input" | "accent">;

/** Divides the active and original columns in side-rail mode. */
export function OriginalValueRail({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (input.comparison !== "side-rail" || frame < RAIL_CUE) {
    return null;
  }
  const { top, pitch, height } = CLEANUP_ROW_GRID;
  return (
    <g data-original-rail="side-rail">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M496 ${top}V${top + pitch * (input.rows.length - 1) + height}`,
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={Math.min(3, scales.stroke(tokens.stroke.hairline))}
        opacity={getSteadyProgress({
          frame,
          from: RAIL_CUE - 1,
          to: TITLE_CUE - 1,
          easing: motion.reveal.easing,
        })}
      />
    </g>
  );
}
