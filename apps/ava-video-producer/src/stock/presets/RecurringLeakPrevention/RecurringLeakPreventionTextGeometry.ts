import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./RecurringLeakPrevention.schema";

/** Stock preset identity for Recurring Leak Prevention text slots. */
export const LEAK_PREVENTION_ITEM = "recurring-leak-prevention";

/** Scaled stroke half-widths from the active theme for leak shapes. */
export type LeakThemeMetrics = {
  pipeWallHalf: number;
  flangeHalf: number;
  outletCapHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  personStrokeHalf: number;
};

/** Complete visibility and animated motion state at one loop frame. */
export type LeakFramePose = {
  frame: number;
  pipeVisible: boolean;
  workerVisible: boolean;
  repairLabelVisible: boolean;
  observationVisible: boolean;
  phaseCaptionVisible: boolean;
  outletFlowVisible: boolean;
  sideLeakVisible: boolean;
  trayVisible: boolean;
  jointRepairVisible: boolean;
  trayCenterX: number;
  handPositionX: number;
  handPositionY: number;
  interventionProgress: number;
};

type LeakDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor: TextSlotIdentity;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type LeakSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type LeakPoseTiming = {
  revealAuthoredFrames: number;
  whipDuration: number;
  heroAuthoredFrames: number;
  phaseCaptionDuration: number;
};

type LeakPoseBuildOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  timing: LeakPoseTiming;
  frame: number;
};

type LeakWorkerKinematics = {
  trayCenterX: number;
  handPositionX: number;
  handPositionY: number;
  interventionProgress: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getLinearRamp(
  frame: number,
  startFrame: number,
  duration: number,
): number {
  if (duration <= 0) {
    return 1;
  }
  return Math.min(1, Math.max(0, (frame - startFrame) / duration));
}

function _mixValue(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

/** Returns scaled stroke half-widths for Recurring Leak Prevention shapes. */
export function getLeakThemeMetrics(
  theme: ResolvedVideoTheme,
): LeakThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const personScale = 80 / 48;
  return {
    pipeWallHalf: scales.stroke(7) / 2,
    flangeHalf: scales.stroke(5) / 2,
    outletCapHalf: scales.stroke(6) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personStrokeHalf: (scales.stroke(2.5) / 2) * personScale,
  };
}

/** Creates a non-text neighbor identity for leak-prevention diagnostics. */
export function createLeakNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: LEAK_PREVENTION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getLeakSlotDiagnostic(
  options: Readonly<LeakDiagnosticOptions>,
): LeakSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

function _getRevealVisible(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): boolean {
  return (
    getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame,
      authoredFrames,
    }) > 0
  );
}

function _getTravelProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getWorkerKinematics(
  options: Readonly<LeakPoseBuildOptions>,
): LeakWorkerKinematics {
  const { input, theme, timing, frame } = options;
  const containment = _getTravelProgress(theme, frame, 39, 23);
  const repair = _getTravelProgress(
    theme,
    frame,
    63,
    timing.heroAuthoredFrames,
  );
  const interventionProgress = _getTravelProgress(theme, frame, 81, 25);
  const trayCenterX = _mixValue(containment, 220, 480);
  const repairTargetX =
    input.repair.gesture === "replace-seal"
      ? _mixValue(interventionProgress, 439, 480)
      : 480;
  return {
    trayCenterX,
    handPositionX: _mixValue(repair, trayCenterX, repairTargetX),
    handPositionY: _mixValue(repair, 430, 260),
    interventionProgress,
  };
}

function _createLeakFramePose(
  options: Readonly<LeakPoseBuildOptions>,
): LeakFramePose {
  const { input, theme, timing, frame } = options;
  const revealFrames = timing.revealAuthoredFrames;
  const pipeVisible = _getRevealVisible(theme, frame, 12, revealFrames);
  const workerVisible = _getRevealVisible(theme, frame, 14, revealFrames);
  const inRetest = frame >= 107;
  return {
    frame,
    pipeVisible,
    workerVisible,
    repairLabelVisible: _getRevealVisible(theme, frame, 63, revealFrames),
    observationVisible: _getRevealVisible(theme, frame, 107, revealFrames),
    phaseCaptionVisible:
      _getLinearRamp(frame, 39, timing.phaseCaptionDuration) > 0,
    outletFlowVisible:
      pipeVisible &&
      (frame < 63 || (inRetest && input.retest !== "not-tested")),
    sideLeakVisible:
      pipeVisible &&
      (frame < 63 || (inRetest && input.retest === "still-leaking")),
    trayVisible:
      workerVisible && _getLinearRamp(frame, 39, timing.whipDuration) > 0,
    jointRepairVisible:
      workerVisible && _getLinearRamp(frame, 63, timing.whipDuration) > 0,
    ..._getWorkerKinematics(options),
  };
}

/** Samples exact visibility and motion poses across all 180 loop frames. */
export function getLeakPreventionTimeline(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): LeakFramePose[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const timing: LeakPoseTiming = {
    revealAuthoredFrames:
      theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel,
    whipDuration: scales.scale(theme.semantic.motion.whip),
    heroAuthoredFrames: theme.semantic.motion.hero,
    phaseCaptionDuration: scales.scale(10),
  };
  return LOOP_FRAMES.map((frame) => {
    return _createLeakFramePose({ input, theme, timing, frame });
  });
}
