import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { DisplacementCues } from "./getDisplacementCues";
import type { ReactNode } from "react";

type Point = { x: number; y: number };
type Props = {
  id: string;
  from: Point;
  to: Point;
  frame: number;
  cues: DisplacementCues;
  accent: string;
};

/** A quarter of a frame ahead, so that the cue frame shows a first trace. */
const LEAD = 0.25;

/** The way from a true place to the moved one, drawn from its start on. */
export function OffsetLine({
  id,
  from,
  to,
  frame,
  cues: { line, settled },
  accent,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("default");
  const progress = getSteadyProgress({
    frame,
    from: line - LEAD,
    to: settled,
    easing,
  });
  const end =
    progress === 1
      ? to
      : {
          x: Motion.mix({ t: progress, from: from.x, to: to.x }),
          y: Motion.mix({ t: progress, from: from.y, to: to.y }),
        };
  return frame < line ? undefined : (
    <SteadyShape
      data-local-offset={id}
      shape={{ kind: "line", x1: from.x, y1: from.y, x2: end.x, y2: end.y }}
      profile={profile}
      stroke={accent}
      strokeWidth={strokeWidth}
    />
  );
}
