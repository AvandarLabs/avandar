import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BUFFER_CUES } from "../bufferCues.constants";
import type { StagePoint } from "../bufferLayout.constants";
import type { ReactNode } from "react";

type Props = {
  origin: StagePoint;
  /** On the stage. */
  radius: number;
  /** The share of the circle it has drawn. */
  sweep: number;
  frame: number;
  stroke: string;
};

/**
 * The arm that draws the circle. It lifts off the radius with its full
 * length, keeps that length all the way, and fades once it is back.
 */
export function CompassArm({
  origin: { x, y },
  radius,
  sweep,
  frame,
  stroke,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const { sweep: cue, judge, armGone } = BUFFER_CUES;
  const gone = getSteadyProgress({
    frame,
    from: judge,
    to: Math.min(judge + reveal.duration, armGone),
    easing: reveal.easing,
  });
  if (frame < cue || gone === 1) {
    return null;
  }
  const angle = sweep * Math.PI * 2;
  return (
    <SteadyShape
      data-compass-arm=""
      shape={{
        kind: "line",
        x1: x,
        y1: y,
        x2: x + Math.cos(angle) * radius,
        y2: y + Math.sin(angle) * radius,
      }}
      profile={sketch.shape}
      {...{ stroke, strokeWidth }}
      opacity={1 - gone}
    />
  );
}
