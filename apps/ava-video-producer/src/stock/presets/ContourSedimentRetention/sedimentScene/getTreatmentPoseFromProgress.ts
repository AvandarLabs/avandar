import { getHillYFromX } from "./getHillYFromX";
import { getSmoothStep } from "./getSmoothStep";
import { getSoftStop } from "./getSoftStop";
import { TREATMENT } from "./sedimentScene.constants";

/** Share of the carry after which the treatment is let down. */
const LOWER_FROM = 0.7;
/** Share of the carry over which the treatment is picked up. */
const LIFT_UNTIL = 0.15;

/**
 * The treatment's top left corner at one point of the carry. It rests on the
 * slope, is lifted just clear of it, follows the slope down, and is let down
 * into its place. At 1 it stands exactly where the sediment will meet it.
 *
 * @param options.hillPaint How far the hill's outline inks above its edge.
 */
export function getTreatmentPoseFromProgress({
  progress,
  hillPaint,
}: Readonly<{ progress: number; hillPaint: number }>): {
  x: number;
  y: number;
} {
  const { startX, seated, height, carryHeight } = TREATMENT;
  const along = getSoftStop({
    value: progress / LOWER_FROM,
    limit: 1,
    ease: 1 / LOWER_FROM - 1,
  });
  const x = seated.x - (1 - along) * (seated.x - startX);
  const lift =
    carryHeight * getSmoothStep({ value: progress, from: 0, to: LIFT_UNTIL });
  const carriedY = getHillYFromX(x) - hillPaint - height - lift;
  const lowered = getSmoothStep({ value: progress, from: LOWER_FROM, to: 1 });
  return { x, y: seated.y - (1 - lowered) * (seated.y - carriedY) };
}
