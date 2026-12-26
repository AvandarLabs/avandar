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
  frame: number;
  stroke: string;
};

/** Frames the radius takes to reach its length. */
const FRAMES = 22;
/** How long before its cue it sets out, so that the cue shows a trace. */
const LEAD = 0.25;

/** The radius, laid out from the origin. It stays as the rule itself. */
export function RadiusRuler({
  origin: { x, y },
  radius,
  frame,
  stroke,
}: Readonly<Props>): ReactNode {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const from = BUFFER_CUES.ruler - LEAD;
  const progress = getSteadyProgress({
    frame,
    from,
    to: Math.min(from + scale(FRAMES), BUFFER_CUES.rulerWhole),
    easing: travel.easing,
  });
  const x2 = x + radius * progress;
  // The smallest radius has no length on the stage until it is complete.
  return x2 === x ? null : (
    <SteadyShape
      data-radius-ruler=""
      shape={{ kind: "line", x1: x, y1: y, x2, y2: y }}
      profile={sketch.shape}
      {...{ stroke, strokeWidth }}
    />
  );
}
