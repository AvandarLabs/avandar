import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchoolTransitionRehearsal.schema";

/** Stock preset identity for School Transition Rehearsal text slots. */
export const SCHOOL_REHEARSAL_ITEM = "school-transition-rehearsal";

/** Reference learner x coordinate used by moving practice-strip slots. */
export const REHEARSAL_REFERENCE_LEARNER_X = 200;

/** Half-width of unscaled 1 px SVG strokes in School Transition Rehearsal. */
export const REHEARSAL_UNIT_HALF_STROKE = 0.5;

/** Motion easing kinds animating School Transition Rehearsal geometry. */
export type RehearsalMotionKind = "travel" | "entrance" | "exit";

/** Scaled stroke half-widths and strip corner radius from the active theme. */
export type RehearsalThemeMetrics = {
  emphasisHalf: number;
  personHalf: number;
  stripCornerRadius: number;
};

/** Learner, companion, locker door, and touch geometry at one frame. */
export type RehearsalFramePose = {
  frame: number;
  learnerX: number;
  companionX: number;
  doorWidth: number;
  doorProgress: number;
  touch: number;
  touchAttack: number;
  touchRelease: number;
  approach: number;
  finalStep: number;
};

/** Geometry diagnostic fields attached to a wrapped rehearsal text slot. */
export type RehearsalSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type RehearsalDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly RehearsalMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _getTouchState(
  frame: number,
  theme: ResolvedVideoTheme,
): { touch: number; touchAttack: number; touchRelease: number } {
  const touchAttack = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame,
    startFrame: 48,
    authoredFrames: theme.semantic.motion.press,
  });
  const touchRelease = getMotionEasingProgressFromTheme({
    theme,
    kind: "exit",
    frame,
    startFrame: 68,
    authoredFrames: theme.semantic.motion.chip,
  });
  return {
    touch: touchAttack * (1 - touchRelease),
    touchAttack,
    touchRelease,
  };
}

function _samplePose(
  frame: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): RehearsalFramePose {
  const approach = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 30,
    authoredFrames: 20,
  });
  const finalStep = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 76,
    authoredFrames: 32,
  });
  const doorProgress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 52,
    authoredFrames: 12,
  });
  const { touch, touchAttack, touchRelease } = _getTouchState(frame, theme);
  return {
    frame,
    learnerX: _mix(finalStep, _mix(approach, 200, 390), 730),
    companionX: _mix(
      finalStep,
      _mix(approach, 115, 290),
      input.finalStepSupport === "alongside" ? 625 : 510,
    ),
    doorWidth: _mix(doorProgress, 110, 14),
    doorProgress,
    touch,
    touchAttack,
    touchRelease,
    approach,
    finalStep,
  };
}

/** Returns scaled stroke half-widths and strip radius from the active theme. */
export function getRehearsalThemeMetrics(
  theme: ResolvedVideoTheme,
): RehearsalThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personHalf: scales.stroke(2.5) / 2,
    stripCornerRadius: scales.corner(5),
  };
}

/** Creates a non-text neighbor identity for rehearsal geometry diagnostics. */
export function createRehearsalNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: SCHOOL_REHEARSAL_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getRehearsalSlotDiagnostic(
  options: Readonly<RehearsalDiagnosticOptions>,
): RehearsalSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
  } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples learner, companion, door, and touch poses across 180 frames. */
export function getRehearsalTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): RehearsalFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    return _samplePose(frame, input, theme);
  });
}
