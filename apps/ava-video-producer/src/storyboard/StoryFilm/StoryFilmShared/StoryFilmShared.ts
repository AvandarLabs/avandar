import { CaptionLayout } from "../../../scenes/layout/CaptionLayout";
import { type Storyboard } from "../../schema/schema";
import { StoryboardTimeline } from "../../schema/StoryboardTimeline";
import { getShotTransitionLayers } from "../getShotTransitionLayers/getShotTransitionLayers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";

const OUTGOING_BLUR_ID = "story-film-outgoing-blur";

/** Theme and caption override options for computing the safe scene height. */
export type SceneHeightOptions = Readonly<{
  theme?: Readonly<ResolvedVideoTheme>;
  fontSize?: number;
  bottom?: number;
  borderWidth?: number;
}>;

function _findShotsAtFrame({
  plan,
  frame,
}: Readonly<{
  plan: Storyboard;
  frame: number;
}>) {
  const shots = StoryboardTimeline.timeline(plan);
  const index = Math.max(
    0,
    shots.findIndex((shot) => {
      return frame >= shot.startFrame && frame < shot.endFrame;
    }),
  );
  return {
    shot: shots[index],
    previous: index > 0 ? shots[index - 1] : undefined,
  };
}

function _getShotLayersAtFrame({
  plan,
  frame,
  motion,
}: Readonly<{
  plan: Storyboard;
  frame: number;
  motion: VideoMotion;
}>) {
  const { shot, previous } = _findShotsAtFrame({ plan, frame });
  const localFrame = frame - shot.startFrame;
  const layers = getShotTransitionLayers({
    transition: shot.transition,
    transitionInFrames: shot.transitionInFrames,
    previousDurationInFrames: previous?.durationInFrames,
    localFrame,
    width: plan.width,
    motion,
  });
  return { shot, previous, localFrame, layers };
}

function _getLoopOutOpacity({
  plan,
  frame,
  motion,
}: Readonly<{
  plan: Storyboard;
  frame: number;
  motion: VideoMotion;
}>): number {
  if (plan.purpose !== "loop") {
    return 1;
  }
  const total = StoryboardTimeline.durationInFrames(plan);
  const loopFade = motion.loopFade.film;
  return (
    1 - motion.ramp(frame, total - loopFade, loopFade, motion.dissolve.easing)
  );
}

function _getSceneHeight(
  plan: Pick<Storyboard, "captions" | "narration" | "width" | "height">,
  options?: SceneHeightOptions,
): number {
  return (
    plan.height -
    (plan.captions
      ? CaptionLayout.captionBand({
          cues: plan.narration,
          width: plan.width,
          height: plan.height,
          theme: options?.theme,
          fontSize: options?.fontSize,
          bottom: options?.bottom,
          borderWidth: options?.borderWidth,
        })
      : 0)
  );
}

/** Selects shot layers, reserves caption space, and fades looping films out. */
export const StoryFilmShared = {
  /**
   * The shot playing at `frame`, the one before it, the shot's own frame,
   * and the transition layers between them.
   */
  getShotLayersAtFrame: _getShotLayersAtFrame,
  /** The shot playing at `frame`, and the one before it, if any. */
  findShotsAtFrame: _findShotsAtFrame,
  /**
   * A loop film's fade back to its ground over its last loop-fade frames.
   * Other films stay opaque.
   */
  getLoopOutOpacity: _getLoopOutOpacity,
  /**
   * The height left for shots. A stable caption band is reserved rather
   * than placing text over scene content.
   */
  getSceneHeight: _getSceneHeight,
  /** SVG filter id shared by the outgoing shot and its horizontal blur. */
  OUTGOING_BLUR_ID,
} as const;
