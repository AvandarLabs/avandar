import { prop, propEq } from "@avandar/utils";
import { StageTheme } from "../../../scenes/StageTheme/StageTheme";
import { STEPPED_COLUMN_WIPE_DEFAULTS } from "../../StoryFilm/SteppedColumnWipe/SteppedColumnWipe";
import { type TiltedWindowProps } from "./StoryboardValidation.types";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { shotSchema } from "../shotSchema/shotSchema";
import type { z } from "zod";
/** Explains why a shot's transition object cannot render as authored. */
function _checkShotTransition({
  shot,
  isFirstShot,
  motion = StageTheme.getClassicStageMotion(),
}: Readonly<{
  shot: z.infer<typeof shotSchema>;
  isFirstShot: boolean;
  motion?: VideoMotion;
}>): string[] {
  const { transition } = shot;
  if (!transition) {
    return [];
  }
  if (isFirstShot) {
    return [`${shot.id}: the first shot has nothing to transition from`];
  }
  if (transition.kind === "cut") {
    return shot.transitionInFrames === 0
      ? []
      : [`${shot.id}: a cut needs transitionInFrames set to 0`];
  }
  if (shot.transitionInFrames === 0) {
    return [`${shot.id}: a transition needs transitionInFrames above 0`];
  }
  if (transition.kind === "stepped-column-wipe") {
    const columns = transition.columns ?? STEPPED_COLUMN_WIPE_DEFAULTS.columns;
    const stagger = transition.staggerFrames ?? motion.stagger.column;
    if (stagger * (columns - 1) >= shot.transitionInFrames) {
      return [
        `${shot.id}: the last wipe column starts after the transition ends; lower columns or staggerFrames`,
      ];
    }
  }
  return [];
}

type WindowPicture = NonNullable<TiltedWindowProps["windows"]>[number];
type PictureArea = NonNullable<WindowPicture["region"]>;

/** Fractions that add up to a whole may miss it by a rounding error. */
const AREA_ROUNDING = 1e-9;

/** Explains why a headline's own end cannot work beside its neighbors. */
function _checkHeadlineEnds(
  headlines: NonNullable<TiltedWindowProps["headlines"]>,
): string[] {
  return [
    headlines.some(({ atFrame, until }) => {
      return until !== undefined && until <= atFrame;
    })
      ? "a headline must stay until after it arrives"
      : "",
    headlines.some(({ until }, index) => {
      const nextArrival = headlines[index + 1]?.atFrame ?? Infinity;
      return until !== undefined && until > nextArrival;
    })
      ? "a headline must be gone when the next one arrives"
      : "",
  ];
}

function _isAreaInside({
  inner,
  outer,
}: Readonly<{ inner: PictureArea; outer: PictureArea }>): boolean {
  return (
    inner.x >= outer.x - AREA_ROUNDING &&
    inner.y >= outer.y - AREA_ROUNDING &&
    inner.x + inner.width <= outer.x + outer.width + AREA_ROUNDING &&
    inner.y + inner.height <= outer.y + outer.height + AREA_ROUNDING
  );
}

/** Explains why a picture's region or highlight cannot be shown. */
function _checkPictureAreas(pictures: readonly WindowPicture[]): string[] {
  const whole = { x: 0, y: 0, width: 1, height: 1 };
  return [
    pictures.some(({ region }) => {
      return region && !_isAreaInside({ inner: region, outer: whole });
    })
      ? "a region must lie inside its picture"
      : "",
    pictures.some(({ highlight, region = whole }) => {
      return highlight && !_isAreaInside({ inner: highlight, outer: region });
    })
      ? "a highlight must lie inside the part of the picture shown"
      : "",
    pictures.some(({ region, scrollSteps }) => {
      return region && scrollSteps;
    })
      ? "a still either scrolls or shows a region"
      : "",
  ];
}

/** Explains why a flip of a set length cannot part when it is told to. */
function _checkFlipSplit(enter: TiltedWindowProps["enter"]): string[] {
  if (enter?.kind !== "flip-split" || !enter.split) {
    return [];
  }
  const { atFrame = 1, durationInFrames = 0, split } = enter;
  return split.atFrame < atFrame + durationInFrames
    ? ["the split must start after the flip ends"]
    : [];
}

/** Explains why the timing or picture options of a shot contradict it. */
function _checkWindowOptions(props: TiltedWindowProps): string[] {
  return [
    ..._checkHeadlineEnds(props.headlines ?? []),
    ..._checkPictureAreas([
      ...(props.windows ?? []),
      ...(props.secondary ? [props.secondary] : []),
      ...(props.pair ?? []).map(prop("window")),
    ]),
    ..._checkFlipSplit(props.enter),
  ];
}

/** Explains why a tilted-window shot cannot render as authored. */
function _checkTiltedWindow({
  props,
  durationInFrames,
}: Readonly<{
  props: TiltedWindowProps;
  durationInFrames: number;
}>): string[] {
  const isPair = props.layout === "pair";
  const windows = props.windows ?? [];
  return [
    isPair && !props.pair ? "the pair layout needs pair columns" : "",
    isPair && props.windows ? "the pair layout takes pair, not windows" : "",
    !isPair && !windows.length ? "a single window layout needs windows" : "",
    !isPair &&
    (props.enter?.kind === "flip-split" || props.enter?.kind === "from-sides")
      ? `${props.enter.kind} enters the pair layout only`
      : "",
    windows[0]?.atFrame !== undefined
      ? "the first window is on screen from the start; omit its atFrame"
      : "",
    windows.slice(1).some(propEq("atFrame", undefined)) ||
    !_areFramesIncreasing(
      windows.slice(1).map((window) => {
        return window.atFrame ?? 0;
      }),
    )
      ? "carousel windows need increasing atFrame values"
      : "",
    !_areFramesIncreasing((props.headlines ?? []).map(prop("atFrame")))
      ? "headlines need increasing atFrame values"
      : "",
    props.camera && !_areFramesIncreasing(props.camera.map(prop("at")))
      ? "camera keys need increasing frames"
      : "",
    (props.pair ?? []).some((column) => {
      return column.counter.endFrame <= column.counter.startFrame;
    })
      ? "a counter must end after it starts"
      : "",
    props.exit && props.exit.atFrame >= durationInFrames
      ? "the exit must start inside the shot"
      : "",
    ..._checkWindowOptions(props),
  ].filter(Boolean);
}
function _areFramesIncreasing(frames: readonly number[]): boolean {
  return frames.every((value, index) => {
    return index === 0 || value > frames[index - 1];
  });
}

/** Validates authored shot transitions and tilted-window schedules. */
export const StoryboardValidation = {
  /** Explains why a shot transition cannot render as authored. */
  checkShotTransition: _checkShotTransition,
  /** Explains why a tilted-window schedule cannot render as authored. */
  checkTiltedWindow: _checkTiltedWindow,
} as const;
