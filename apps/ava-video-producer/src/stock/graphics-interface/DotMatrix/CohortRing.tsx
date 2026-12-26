import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DOT_RADIUS, LEGEND_CUE } from "./DotMatrix.constants";
import type { CohortDot } from "./getCohortGeometryFromInput";
import type { ReactNode } from "react";

type Props = { dot: CohortDot; frame: number; accent: string };

/** How far the ring opens around a dot, well short of its neighbors. */
const RING_REACH = 5;
/** The heaviest ring that still reads as hollow. */
const HEAVIEST_RING = 3;
/** The most frames a ring is seen for. */
const LONGEST_RING = 6;

/**
 * The hollow ring that opens around a dot as it fills, and clears again. The
 * last rings are short, because the picture is still from the final count on.
 */
export function CohortRing({ dot, frame, accent }: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { fillsAt } = dot;
  if (fillsAt === undefined || frame < fillsAt) {
    return null;
  }
  const opened = getSteadyProgress({
    frame,
    from: fillsAt,
    to: Math.min(LEGEND_CUE, fillsAt + Math.min(LONGEST_RING, motion.chip)),
    easing: motion.exit.easing,
  });
  return opened < 1 ? (
    <g opacity={1 - opened} data-cohort-ring="true">
      <SteadyShape
        shape={{
          kind: "circle",
          cx: dot.x,
          cy: dot.y,
          r: Motion.mix({
            t: opened,
            from: DOT_RADIUS,
            to: DOT_RADIUS + RING_REACH,
          }),
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={Math.min(HEAVIEST_RING, shapes.stroke(stroke.outline))}
      />
    </g>
  ) : null;
}
