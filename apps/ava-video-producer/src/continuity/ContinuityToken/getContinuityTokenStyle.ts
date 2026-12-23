import { StageTheme } from "../../scenes/StageTheme/StageTheme";
import type { useVideoMotion } from "../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../videoTheme/useVideoShapeScales";
import type { ResolvedVideoComponents } from "../../videoTheme/videoTheme.types";
import type { useVideoTokens } from "../../videoTheme/videoThemeHelpers";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { CSSProperties } from "react";

type Options = {
  frame: number;
  token: NonNullable<ContinuityBeat["token"]>;
  /** Film frame on which the token's beat starts. */
  at: number;
  /** Film frame on which the token has finished arriving. */
  landedAt: number;
  /** Film frame on which the next beat takes the token over. */
  departsAt: number;
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  tokens: ReturnType<typeof useVideoTokens>;
  sharedObject: ResolvedVideoComponents["SharedObject"];
};
/** Frame the shared object starts fading in. */
const FADE_IN_AT = 12;
/** Frames into its beat an outline token starts fading. */
const OUTLINE_FADE_AFTER = 60;
/** The frame a token starts fading in: its authored lead, or the film clock. */
function _getAppearFrame({
  token,
  departsAt,
}: Readonly<Pick<Options, "token" | "departsAt">>): number {
  return token.appearBefore === undefined
    ? FADE_IN_AT
    : departsAt - token.appearBefore;
}
/**
 * How much of an outline is left. A label stays, and so does an outline that
 * appears late to be carried into the next beat. An authored clear frame wins
 * over the shared fade, which it shortens so the outline still lands first.
 */
function _getOutlineRemaining({
  frame,
  token,
  at,
  landedAt,
  motion,
  tokens,
  sharedObject,
}: Readonly<Options>): number {
  const { appearance, appearBefore, outlineClearBy } = token;
  const fade = motion.reveal.easing;
  if (outlineClearBy !== undefined) {
    const clearAt = at + outlineClearBy;
    const exit = motion.scale(tokens.motion.press);
    const duration =
      clearAt > landedAt ? Math.min(exit, clearAt - landedAt) : exit;
    return 1 - motion.ramp(frame, clearAt - duration, duration, fade);
  }
  if (appearance === "label" || appearBefore !== undefined) {
    return 1;
  }
  const duration = motion.scale(sharedObject.outlineFade);
  return 1 - motion.ramp(frame, at + OUTLINE_FADE_AFTER, duration, fade);
}
/** Compute the shared token's themed corners, fill and frame-driven opacity. */
export function getContinuityTokenStyle(
  options: Readonly<Options>,
): CSSProperties {
  const { frame, token, motion, scales, tokens, sharedObject } = options;
  const isSketched = tokens.sketch.box.roughness > 0;
  return {
    ...StageTheme.getStageTextStyle({
      role: tokens.text.stage.sharedObject,
      fields: [],
    }),
    borderColor: isSketched ? "transparent" : undefined,
    borderRadius: isSketched ? 0 : scales.corner(tokens.corner.sharedObject),
    background: token.appearance === "outline" ? "transparent" : undefined,
    opacity:
      motion.ramp(
        frame,
        _getAppearFrame(options),
        motion.scale(sharedObject.fadeIn),
        motion.reveal.easing,
      ) * _getOutlineRemaining(options),
  };
}
