import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getMergePointAtProgress,
  makeMergeCurveSamples,
} from "./mergeTravelHelpers";
import {
  CONTACT_FRAMES,
  MERGE,
  SOURCE_STEP,
  TRAVEL_FROM,
} from "./SourceMerge.constants";
import { useMergeLayout } from "./useMergeLayout";
import type { Point } from "../../graphics-common/graphicCommon.types";

/** One source's route into the hub and how far it has come this frame. */
export type SourceTravelGeometry = {
  from: Point;
  port: Point;
  contact: number;
  progress: number;
  /** Points along the route, which its bright front is drawn through. */
  samples: readonly Point[];
  /** The front's tip, which the traveling dot sits on. */
  tip: Point;
};

/** Length of the route already painted on the frame travel launches. */
const LAUNCH_LENGTH = 8;

/**
 * One source's route from its card's painted edge to its port, on the painted
 * edge of the hub.
 * `SourceRow` draws the front along it and `SourceTravel` the dot and port,
 * so all of them share one tip.
 */
export function useSourceTravel({
  index,
  numSources,
  frame,
}: Readonly<{
  index: number;
  numSources: number;
  frame: number;
}>): SourceTravelGeometry {
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { sourceEdge, hubReach } = useMergeLayout();
  const centerY = MERGE.y + (index - (numSources - 1) / 2) * SOURCE_STEP;
  const from = { x: sourceEdge, y: centerY };
  const distance = Math.hypot(from.x - MERGE.x, from.y - MERGE.y);
  const port = {
    x: MERGE.x + ((from.x - MERGE.x) / distance) * hubReach,
    y: MERGE.y + ((from.y - MERGE.y) / distance) * hubReach,
  };
  const contact = CONTACT_FRAMES[index] ?? CONTACT_FRAMES.at(-1)!;
  const traveled = getSteadyProgress({
    frame,
    from: TRAVEL_FROM,
    to: contact,
    easing: motion.travel.easing,
  });
  const launch = Math.min(
    1,
    LAUNCH_LENGTH / Math.hypot(from.x - port.x, from.y - port.y),
  );
  const progress = frame < TRAVEL_FROM ? 0 : launch + (1 - launch) * traveled;
  const samples = makeMergeCurveSamples({
    from,
    to: port,
    tension: edge.curveTension,
  });
  const tip = getMergePointAtProgress({ samples, progress });
  return { from, port, contact, progress, samples, tip };
}
