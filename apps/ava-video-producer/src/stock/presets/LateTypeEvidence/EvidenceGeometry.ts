import { makeVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionScalesFromTokens";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { TRANSFER_CUE, RESOLVED_CUE } from "./evidenceTiming";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./LateTypeEvidence.schema";
/** Evidence cell and bracket geometry shared by paint and preflight. */
export const EvidenceGeometry = {
  cell: (index: number, output = false) => {
    const x = output ? 540 : 64;
    const y = 225 + index * 50;
    return { x, y, width: 330, height: 42, textX: x + 24, textY: y + 26 };
  },
  lateRise: 16,
  transferFrames: 28,
  sourceArrivalFrames: 30,
  bracketX: 414,
  bracketWidth: 14,
  bracketPath: (input: Input, progress: number) => {
    return `M 414 225 h 14 v ${(input.values.length * 50 - 8) * progress} h -14`;
  },
} as const;
/** Late-cell translation interval for neighboring evidence text checks. */
export function getEvidenceLateArrivalBounds(
  theme: ResolvedVideoTheme,
): Readonly<{ minimum: number; maximum: number }> {
  const bounds = getChartMotionProgressBounds(theme, "entrance");
  return {
    minimum: 16 * (1 - bounds.maximum),
    maximum: 16 * (1 - bounds.minimum),
  };
}
/** A bracket can only remount beside outputs after their travel has settled. */
export function getEvidenceTransferLimitation(
  input: Input,
  theme: ResolvedVideoTheme,
): string | undefined {
  const bounds = getChartMotionProgressBounds(theme, "travel");
  if (bounds.minimum !== 0 || bounds.maximum !== 1) {
    return "motion.travel.easing";
  }
  const motion = theme.semantic.motion;
  const scales = makeVideoMotionScalesFromTokens(motion);
  const finish =
    TRANSFER_CUE +
    (input.values.length - 1) * scales.scaleStagger(motion.stagger.list) +
    scales.scale(EvidenceGeometry.transferFrames);
  return finish <= RESOLVED_CUE
    ? undefined
    : motion.tempo < 1
      ? "motion.tempo"
      : motion.staggerScale !== 1
        ? "motion.staggerScale"
        : "motion.stagger.list";
}
