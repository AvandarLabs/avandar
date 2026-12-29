import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getStepCue } from "../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLUSTER_CUES } from "./clusterCues.constants";
import type { ReactNode } from "react";

/** From one point to the next, before the theme spreads or gathers them. */
const POINT_STAGGER = 3;
/** The frames each point keeps to come in. */
const POINT_FRAMES = 14;

type Props = {
  frame: number;
  index: number;
  numPoints: number;
  children: ReactNode;
  [data: `data-${string}`]: string | number | undefined;
};

/** Brings in one point, on the map and in the list on the same frame. */
export function PointFade({
  index,
  numPoints,
  ...group
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const cue = getStepCue({
    cue: CLUSTER_CUES.points,
    end: CLUSTER_CUES.lastPoint + POINT_FRAMES,
    index,
    numSteps: numPoints,
    needed: POINT_FRAMES,
    stagger: motion.scaleStagger(POINT_STAGGER),
  });
  return (
    <CueFadeIn {...group} cue={cue} last={cue + POINT_FRAMES} step="reveal" />
  );
}
