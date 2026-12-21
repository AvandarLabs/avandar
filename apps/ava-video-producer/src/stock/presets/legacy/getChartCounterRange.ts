import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";

type Interval = Readonly<{ minimum: number; maximum: number }>;
/**
 * Bounds the actual themed counter math without sampling or changing timing.
 * A Bezier output lies inside its control-point hull. The two bar ramps may
 * overlap. Interval products retain all four endpoint products.
 */
export function getChartCounterRange({
  theme,
  from = 0,
  to,
  isBar = false,
}: Readonly<{
  theme: ResolvedVideoTheme;
  from?: number;
  to: number;
  isBar?: boolean;
}>): Interval & Readonly<{ hasNegativeZero: boolean }> {
  const reveal = getChartMotionProgressBounds(theme, "reveal");
  const progress = isBar
    ? getChartMotionProgressBounds(theme, "travel")
    : reveal;
  const endpoints = [
    from + (to - from) * progress.minimum,
    from + (to - from) * progress.maximum,
  ];
  const values = isBar
    ? endpoints.flatMap((value) => {
        return [value * reveal.minimum, value * reveal.maximum];
      })
    : endpoints;
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
  return {
    minimum: Math.round(minimum),
    maximum: Math.round(maximum),
    hasNegativeZero: minimum < 0,
  };
}
function _getEasingBounds(easing: EasingValue | undefined): Interval {
  if (!easing) {
    return { minimum: NaN, maximum: NaN };
  }
  if ("powerInOut" in easing) {
    return Number.isFinite(easing.powerInOut) && easing.powerInOut >= 1
      ? { minimum: 0, maximum: 1 }
      : { minimum: NaN, maximum: NaN };
  }
  const values = [0, 1, easing[1], easing[3]];
  return { minimum: Math.min(...values), maximum: Math.max(...values) };
}

/** Conservative output hull of an effective themed motion curve. */
export function getChartMotionProgressBounds(
  theme: ResolvedVideoTheme,
  kind: "reveal" | "travel" | "entrance",
): Interval {
  const motion = theme.semantic.motion;
  const easing =
    motion.easingProfile === "authored"
      ? motion[kind].easing
      : motion.easingProfiles[motion.easingProfile];
  return _getEasingBounds(easing);
}
