import { Motion } from "../../../../motion";
import { getCueOpacity } from "../../../primitives/getCueOpacity";
import { getProgressFromCue } from "../../../primitives/getProgressFromCue";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getBranchAngle,
  JUNCTION,
  type DetourPath,
} from "../detourPathHelpers";
import { EXCEPTION_CUE, EXCEPTION_READ_BY } from "../detourSchedule";
import { MAX_LINE, POST_REACH } from "../detourStage.constants";
import type { ReactNode } from "react";

type Props = { frame: number; path: DetourPath; lineWidth: number };

const POST = `M${JUNCTION.x} ${JUNCTION.y - POST_REACH} V${JUNCTION.y + POST_REACH}`;
const LATCH = `M${JUNCTION.x} ${JUNCTION.y} H${JUNCTION.x + 38}`;

/** How far the latch is open and how much of its highlight shows. */
function useLatch(frame: number): { opening: number; highlight: number } {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  return {
    opening: getProgressFromCue({
      frame,
      cue: EXCEPTION_CUE,
      to: Math.min(EXCEPTION_READ_BY, EXCEPTION_CUE - 1 + reveal.duration),
      easing: reveal.easing,
    }),
    highlight: getCueOpacity({
      frame,
      cue: EXCEPTION_CUE,
      fullBy: EXCEPTION_READ_BY,
      step: reveal,
    }),
  };
}

/**
 * The gate on the usual route. Its latch lies quietly along the route until
 * the exception is named. Then it turns to the direction the branch leaves
 * the junction in, so the branch continues it.
 */
export function RuleGate({
  frame,
  path,
  lineWidth,
}: Readonly<Props>): ReactNode {
  const { color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { opening, highlight } = useLatch(frame);
  const latch = {
    shape: { kind: "path", d: LATCH } as const,
    profile: sketch.shape,
    strokeWidth: Math.min(MAX_LINE, scales.stroke(stroke.heavy)),
  };
  return (
    <g data-rule-gate="true">
      <SteadyShape
        shape={{ kind: "path", d: POST }}
        profile={sketch.shape}
        stroke={color.inactive}
        strokeWidth={lineWidth}
      />
      <g
        data-side-latch="true"
        transform={`rotate(${Motion.mix({
          t: opening,
          from: 0,
          to: getBranchAngle(path),
        })} ${JUNCTION.x} ${JUNCTION.y})`}
      >
        <SteadyShape {...latch} stroke={color.inactive} />
        {highlight > 0 ? (
          <SteadyShape
            {...latch}
            stroke={color.highlight}
            opacity={highlight}
          />
        ) : null}
      </g>
    </g>
  );
}
