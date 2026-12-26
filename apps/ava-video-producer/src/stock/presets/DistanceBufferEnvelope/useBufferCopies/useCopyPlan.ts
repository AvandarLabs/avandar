import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BUFFER_CUES } from "../bufferCues.constants";
import { getCopySchedule, type CopySchedule } from "./copyScheduleHelpers";
import { getCopyRoute } from "./getCopyRoute";
import type { StagePoint } from "../bufferLayout.constants";
import type { BufferPlace } from "../getBufferPlaces";

/** The schedule of all copies, their ways, and how they move on them. */
export type CopyPlan = CopySchedule & {
  routes: StagePoint[][];
  getProgress: (options: { frame: number; travel: number }) => number;
};

/** Frames a copy takes, and the fewest it takes in a quick theme. */
const TRAVEL = { usual: 24, least: 5 };

/** When every copy leaves, the way it takes, and how it moves on it. */
export function useCopyPlan({
  inside,
  marks,
}: Readonly<{
  inside: readonly BufferPlace[];
  /** The middle of everything in the plot that a copy goes around. */
  marks: readonly StagePoint[];
}>): CopyPlan {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const getProgress = (options: { frame: number; travel: number }): number => {
    return getSteadyProgress({
      frame: options.frame,
      from: 0,
      to: options.travel,
      easing: travel.easing,
    });
  };
  const routes = inside.map(({ point }, rank) => {
    return getCopyRoute({ point, rank, marks });
  });
  const most = BUFFER_CUES.copiesLanded - BUFFER_CUES.copies;
  const longest = Math.min(scale(TRAVEL.usual), most);
  const schedule = getCopySchedule({
    routes,
    getProgress,
    longest: Math.max(TRAVEL.least, longest),
  });
  return { ...schedule, routes, getProgress };
}
