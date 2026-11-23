import type { ResolvedVideoSemantic } from "../videoTheme.types";

/**
 * Renderer-free duration and stagger scaling for motion and layout contracts.
 */
export type VideoMotionScales = Readonly<{
  /** Divides a duration by tempo while leaving cue frames unchanged. */
  scale: (frames: number) => number;
  /** Applies the stagger multiplier before dividing by tempo. */
  scaleStagger: (frames: number) => number;
}>;

/**
 * Gives renderers and pure layout certificates the same themed duration and
 * stagger operations, for example when checking whether two motions coexist.
 */
export function createVideoMotionScalesFromTokens(
  motion: Pick<ResolvedVideoSemantic["motion"], "tempo" | "staggerScale">,
): VideoMotionScales {
  const scale = (frames: number) => {
    return frames / motion.tempo;
  };
  return {
    scale,
    scaleStagger: (frames) => {
      return scale(frames * motion.staggerScale);
    },
  };
}
