type EasingFunction = (progress: number) => number;

/** Steps a curve is searched in for its first arrival. */
const NUM_STEPS = 256;
const NUM_HALVINGS = 40;

/** The first point of a curve, from 0 to 1, that reaches its target. */
function _getArrival(easing: EasingFunction): number {
  const firstStep = Array.from({ length: NUM_STEPS }, (_, index) => {
    return (index + 1) / NUM_STEPS;
  }).find((progress) => {
    return progress === 1 || easing(progress) >= 1;
  })!;
  if (firstStep === 1) {
    return 1;
  }
  return Array.from({ length: NUM_HALVINGS }).reduce<{
    before: number;
    after: number;
  }>(
    ({ before, after }) => {
      const middle = (before + after) / 2;
      return easing(middle) >= 1
        ? { before, after: middle }
        : { before: middle, after };
    },
    { before: firstStep - 1 / NUM_STEPS, after: firstStep },
  ).after;
}

/**
 * A theme's travel curve up to its first arrival, spread over the whole move.
 *
 * A curve that passes its target would set the report down long before the
 * last frame of its drop, while the tray still waits for it. Without the part
 * after the first arrival, every curve lands on the last frame. A curve that
 * only arrives at its end is returned unchanged in effect. Read by
 * `getReportScheduleFromMotion`.
 */
export function getLandingEasingFromCurve(
  easing: EasingFunction,
): EasingFunction {
  const arrival = _getArrival(easing);
  return (progress) => {
    return easing(progress * arrival);
  };
}
