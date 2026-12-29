import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import { getLaneY } from "../getLaneY";
import type { PredictionWalk } from "../useExperimentState";

const { ballRadius, flag, learner, ruler } = EXPERIMENT_PLACES;
/** Room for the heaviest line around whatever a line passes. */
const CLEARANCE = 6;
/** Half the width of a walking learner. */
const HALF_LEARNER = learner.size / 4;
/** The line ends over the ball, which rolls through to the ruler. */
const END = ruler.y - 2 * (ballRadius + CLEARANCE);

/** One stretch of the line under a flag. */
type DropLine = { from: number; to: number };

/**
 * The stretches of the line from a flag down to the ruler. It is open where it
 * would lead through the flag, the number or the learner of a lane below, and
 * where the ball rolls.
 */
export function getDropLines({
  index,
  walks,
}: Readonly<{ index: number; walks: readonly PredictionWalk[] }>): DropLine[] {
  const { targetX } = walks[index];
  const gaps = walks.flatMap(({ x }, lane) => {
    const isInTheWay =
      targetX > x - learner.behind - HALF_LEARNER - CLEARANCE &&
      targetX < x + flag.width + CLEARANCE;
    const y = getLaneY(lane);
    return lane > index && isInTheWay
      ? [{ from: y + flag.top - CLEARANCE, to: y + flag.foot + CLEARANCE }]
      : [];
  });
  const starts = [
    getLaneY(index) + flag.foot + CLEARANCE,
    ...gaps.map(({ to }) => {
      return to;
    }),
  ];
  const ends = [
    ...gaps.map(({ from }) => {
      return from;
    }),
    END,
  ];
  return starts.map((from, part) => {
    return { from, to: ends[part] };
  });
}
