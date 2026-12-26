import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import {
  getServiceLayoutFromInput,
  SERVICE_CASE,
  SERVICE_PART,
  SERVICE_PLACES,
  type ServiceLayout,
} from "./getServiceLayoutFromInput";
import {
  getWorkerFromSteps,
  type ServiceWorkerPose,
  type ServicePoint,
} from "./getWorkerFromSteps";
import { SERVICE_CUES } from "./serviceCues.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ServiceablePanelSwap.schema";

/**
 * The usual length of a move, as a share of the frames it has. A slower theme
 * takes longer and is still done in time for the step after it.
 */
const USUAL_SHARE = 0.8;

/** The steps of the swap that take a stretch of frames. */
type ServiceStep = Exclude<keyof typeof SERVICE_CUES, "words">;

/** How far each step of the swap has come, from 0 to 1. */
export type ServiceSteps = Record<ServiceStep, number>;

/** One frame of the swap, for everything that draws a part of it. */
export type ServiceScene = {
  layout: ServiceLayout;
  original: ServicePoint;
  replacement: ServicePoint;
  /** How far each leaf of the latch has slid from the middle. */
  latchSlide: number;
  worker: ServiceWorkerPose;
};

/** From the middle of the opening to one of its ends. */
const LEAF = SERVICE_PART.width / 2 + SERVICE_CASE.gap;

/** How far each step has come, at the theme's tempo or in time for the next. */
function _getSteps({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): ServiceSteps {
  const getStep = (step: ServiceStep): number => {
    const { cue, last } = SERVICE_CUES[step];
    return getCueProgress({
      frame,
      cue,
      last,
      frames: motion.scale(USUAL_SHARE * (last - cue)),
      easing: motion.travel.easing,
    });
  };
  return {
    reach: getStep("reach"),
    open: getStep("open"),
    grip: getStep("grip"),
    takeOut: getStep("takeOut"),
    putAway: getStep("putAway"),
    release: getStep("release"),
    walk: getStep("walk"),
    gripNew: getStep("gripNew"),
    bring: getStep("bring"),
    seat: getStep("seat"),
    shut: getStep("shut"),
    letGo: getStep("letGo"),
  };
}

/**
 * The one state of a frame that the parts, the latch and the worker are drawn
 * from, so that a hand, what it holds and the way ahead always agree.
 */
export function getServiceSceneFromFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): ServiceScene {
  const layout = getServiceLayoutFromInput(input);
  const { slotX } = layout;
  const { removed, arriving } = SERVICE_PLACES;
  const { slotY, floorY } = SERVICE_PART;
  const steps = _getSteps({ frame, motion });
  const original = {
    x: Motion.mix({ t: steps.putAway, from: slotX, to: removed }),
    y: Motion.mix({ t: steps.takeOut, from: slotY, to: floorY }),
  };
  const replacement = {
    x: Motion.mix({ t: steps.bring, from: arriving, to: slotX }),
    y: Motion.mix({ t: steps.seat, from: floorY, to: slotY }),
  };
  const latchSlide = LEAF * steps.open * (1 - steps.shut);
  return {
    layout,
    original,
    replacement,
    latchSlide,
    worker: getWorkerFromSteps({
      steps,
      slotX,
      original,
      replacement,
      latchSlide,
    }),
  };
}
