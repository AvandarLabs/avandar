import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
/**
 * Bounds the original Arrive rise for stem and gate clearance without
 * sampling.
 */
export function getDecisionEntranceRange(
  theme: ResolvedVideoTheme,
): Readonly<{ minimum: number; maximum: number }> {
  const motion = theme.semantic.motion;
  if (motion.entranceStyle !== "rise") {
    return { minimum: 0, maximum: 0 };
  }
  const easing =
    motion.easingProfile === "authored"
      ? motion.entrance.easing
      : motion.easingProfiles[motion.easingProfile];
  const hull =
    easing && !("powerInOut" in easing) ? [0, 1, easing[1], easing[3]] : [0, 1];
  const offsets = hull.map((progress) => {
    return (motion.entrance.distance ?? Number.NaN) * (1 - progress);
  });
  return { minimum: Math.min(...offsets), maximum: Math.max(...offsets) };
}
