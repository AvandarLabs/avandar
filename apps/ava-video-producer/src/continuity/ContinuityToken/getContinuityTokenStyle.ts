import { StageTheme } from "../../scenes/StageTheme/StageTheme";
import type { useVideoMotion } from "../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../videoTheme/useVideoShapeScales";
import type { ResolvedVideoComponents } from "../../videoTheme/videoTheme.types";
import type { useVideoTokens } from "../../videoTheme/videoThemeHelpers";
import type { ContinuityTokenStint } from "./getContinuityTokenStints";
import type { CSSProperties } from "react";

type Options = {
  frame: number;
  /** The object's time on screen so far, one stint per beat, in order. */
  stints: readonly ContinuityTokenStint[];
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  tokens: ReturnType<typeof useVideoTokens>;
  sharedObject: ResolvedVideoComponents["SharedObject"];
};
/** Frame the shared object starts fading in. */
const FADE_IN_AT = 12;
/** Frames into its beat an outline token starts fading. */
const OUTLINE_FADE_AFTER = 60;
/**
 * The frame an object starts fading in: the lead authored on the beat that
 * introduced it, or the film clock.
 */
function _getAppearFrame({
  token,
  departsAt,
}: Readonly<ContinuityTokenStint>): number {
  return token.appearBefore === undefined
    ? FADE_IN_AT
    : departsAt - token.appearBefore;
}
/** How much of an outline an authored exit leaves. It always lands first. */
function _getAuthoredOutline({
  frame,
  stint: { landedAt, outlineClearAt },
  motion,
  tokens,
}: Readonly<
  Pick<Options, "frame" | "motion" | "tokens"> & { stint: ContinuityTokenStint }
>): number {
  if (outlineClearAt === undefined) {
    return 1;
  }
  const duration = Math.min(
    motion.scale(tokens.motion.press),
    outlineClearAt - landedAt,
  );
  return (
    1 -
    motion.ramp(
      frame,
      outlineClearAt - duration,
      duration,
      motion.reveal.easing,
    )
  );
}
/**
 * How much of an outline the shared clock leaves. A label stays, and so does
 * an outline that times its own appearance or exit.
 */
function _getSharedOutline({
  frame,
  stint: { token, at },
  motion,
  sharedObject,
}: Readonly<
  Pick<Options, "frame" | "motion" | "sharedObject"> & {
    stint: ContinuityTokenStint;
  }
>): number {
  if (
    token.appearance === "label" ||
    token.appearBefore !== undefined ||
    token.outlineClearBy !== undefined
  ) {
    return 1;
  }
  const duration = motion.scale(sharedObject.outlineFade);
  return (
    1 -
    motion.ramp(frame, at + OUTLINE_FADE_AFTER, duration, motion.reveal.easing)
  );
}
/** Entrance and exits together, carried across every handoff so far. */
function _getOpacity(options: Readonly<Options>): number {
  const { frame, stints, motion, sharedObject } = options;
  const appeared = motion.ramp(
    frame,
    _getAppearFrame(stints[0]),
    motion.scale(sharedObject.fadeIn),
    motion.reveal.easing,
  );
  return stints.reduce(
    (opacity, stint) => {
      return opacity * _getAuthoredOutline({ ...options, stint });
    },
    appeared * _getSharedOutline({ ...options, stint: stints.at(-1)! }),
  );
}
/** Compute the shared token's themed corners, fill and frame-driven opacity. */
export function getContinuityTokenStyle(
  options: Readonly<Options>,
): CSSProperties {
  const { stints, scales, tokens } = options;
  const isSketched = tokens.sketch.box.roughness > 0;
  return {
    ...StageTheme.getStageTextStyle({
      role: tokens.text.stage.sharedObject,
      fields: [],
    }),
    borderColor: isSketched ? "transparent" : undefined,
    borderRadius: isSketched ? 0 : scales.corner(tokens.corner.sharedObject),
    background:
      stints.at(-1)?.token.appearance === "outline" ? "transparent" : undefined,
    opacity: _getOpacity(options),
  };
}
