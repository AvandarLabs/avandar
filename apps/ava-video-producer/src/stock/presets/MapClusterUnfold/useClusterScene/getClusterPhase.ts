import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { CLUSTER_CUES } from "../clusterCues.constants";

/** Where the points are, and how far they are on their way together. */
export type ClusterPhase = {
  name: "apart" | "joining" | "together" | "leaving";
  /** 0 with every point in its own place, 1 with all of them together. */
  grouping: number;
};

/**
 * What the points do on a frame. Heading, counts and marks all read this one
 * state, so none of them changes before or after the others.
 */
export function getClusterPhase({
  frame,
  easing,
}: Readonly<{
  frame: number;
  easing: (progress: number) => number;
}>): ClusterPhase {
  const { joining, together, leaving, home } = CLUSTER_CUES;
  const landing = getLandingEasingFromCurve(easing);
  if (frame < joining || frame >= home) {
    return { name: "apart", grouping: 0 };
  }
  if (frame >= together && frame < leaving) {
    return { name: "together", grouping: 1 };
  }
  // Each cue frame is the first one that shows the points on their way.
  const isJoining = frame < together;
  const from = isJoining ? joining - 1 : leaving - 1;
  const to = isJoining ? together : home;
  const progress = getSteadyProgress({ frame, from, to, easing: landing });
  return isJoining
    ? { name: "joining", grouping: progress }
    : { name: "leaving", grouping: 1 - progress };
}
