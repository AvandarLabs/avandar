import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BUFFER_CUES } from "../bufferCues.constants";
import { BufferCircle } from "./BufferCircle";
import { CompassArm } from "./CompassArm";
import { RadiusRuler } from "./RadiusRuler";
import type { StagePoint } from "../bufferLayout.constants";
import type { BufferInks } from "../useBufferInks";
import type { ReactNode } from "react";

type Props = {
  origin: StagePoint;
  /** On the stage. */
  radius: number;
  frame: number;
  inks: BufferInks;
};

/** Frames the arm takes for the whole circle. */
const SWEEP_FRAMES = 50;
/** How much of the accent lies on the area in the circle. */
const AREA_ALPHA = 0.04;

/**
 * The rule as a drawing: a radius, the arm of that length, the circle it
 * draws, and the area in the circle once the points are judged by it.
 */
export function BufferCompass({
  origin,
  radius,
  frame,
  inks: { inside, quiet },
}: Readonly<Props>): ReactNode {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const { sweep: cue, closed, judge, judged } = BUFFER_CUES;
  const sweep = getSteadyProgress({
    frame,
    from: cue,
    to: Math.min(cue + scale(SWEEP_FRAMES), closed),
    easing: travel.easing,
  });
  return (
    <g>
      <CueFadeIn frame={frame} cue={judge} last={judged} step="reveal">
        <circle
          cx={origin.x}
          cy={origin.y}
          r={radius}
          fill={inside}
          fillOpacity={wash(AREA_ALPHA)}
        />
      </CueFadeIn>
      <RadiusRuler {...{ origin, radius, frame }} stroke={quiet} />
      <BufferCircle {...{ origin, radius, sweep }} stroke={inside} />
      <CompassArm {...{ origin, radius, sweep, frame }} stroke={inside} />
    </g>
  );
}
