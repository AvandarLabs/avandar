import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ReturningLearnerWorktable.schema";

/** Stock preset identity for Returning Learner Worktable text slots. */
export const RETURNING_LEARNER_ITEM = "returning-learner-worktable";

/** Half of the literal 1 px SVG stroke on cards, trail, and review links. */
export const RETURNING_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and card radii for Returning Learner Worktable. */
export type ReturningThemeMetrics = {
  defaultHalf: number;
  outlineHalf: number;
  emphasisHalf: number;
  personHalf: number;
  sampleRadius: number;
  activityRadius: number;
};

/** Shared theme, timeline, and obstacle context for Returning Learner slots. */
export type ReturningBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ReturningFramePose[];
  metrics: ReturningThemeMetrics;
};

/** Frame-sampled positions and visibility for Returning Learner Worktable. */
export type ReturningFramePose = {
  frame: number;
  portfolioOffset: number;
  teacherX: number;
  handX: number;
  activityProgress: readonly number[];
  activityVisible: readonly boolean[];
  activityX: readonly number[];
};

type ReturningDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Diagnostic fields returned for unsupported Returning Learner geometry. */
export type ReturningSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const PERSON_BASE_STROKE = 2.5;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _travelProgress(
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

function _getTeacherXAtFrame(
  theme: ResolvedVideoTheme,
  frame: number,
  numActivities: number,
): number {
  const activeIndex = Math.min(
    numActivities - 1,
    Math.max(0, Math.floor((frame - 90) / 16)),
  );
  const cycleStart = 90 + activeIndex * 16;
  const pickup = _travelProgress(
    theme,
    frame,
    cycleStart,
    theme.semantic.motion.press,
  );
  const placement = _travelProgress(theme, frame, cycleStart + 4, 12);
  const previousX = activeIndex === 0 ? 700 : 350 + (activeIndex - 1) * 110;
  if (frame < 90) {
    return 700;
  }
  if (frame >= 90 + numActivities * 16) {
    return 350 + (numActivities - 1) * 110;
  }
  return frame < cycleStart + 4
    ? _mix(pickup, previousX, 700)
    : _mix(placement, 700, 350 + activeIndex * 110);
}

/** Returns scaled stroke half-widths and card radii from semantic tokens. */
export function getReturningThemeMetrics(
  theme: ResolvedVideoTheme,
): ReturningThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personHalf: scales.stroke(PERSON_BASE_STROKE) / 2,
    sampleRadius: scales.corner(2),
    activityRadius: scales.corner(3),
  };
}

/** Creates a non-text neighbor identity for Returning Learner Worktable. */
export function createReturningNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: RETURNING_LEARNER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel easing diagnostics. */
export function getReturningSlotDiagnostic(
  options: Readonly<ReturningDiagnosticOptions>,
): ReturningSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples portfolio, teacher, and activity poses across loop frames 0..179. */
export function getReturningTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReturningFramePose[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const activityStagger = scales.scaleStagger(16);
  const heroAuthored = theme.semantic.motion.hero;
  const numActivities = input.returnActivities.length;
  return LOOP_FRAMES.map((frame) => {
    const away =
      _travelProgress(theme, frame, 36, 24) *
      (1 - _travelProgress(theme, frame, 72, heroAuthored));
    const teacherX = _getTeacherXAtFrame(theme, frame, numActivities);
    const activityProgress = input.returnActivities.map((_activity, index) => {
      return _travelProgress(theme, frame, 94 + index * activityStagger, 12);
    });
    const activityVisible = input.returnActivities.map((_activity, index) => {
      return frame >= 94 + index * activityStagger;
    });
    const activityX = activityProgress.map((progress, index) => {
      return _mix(progress, 650, 300 + index * 110);
    });
    return {
      frame,
      portfolioOffset: 500 * away,
      teacherX,
      handX: teacherX - 50,
      activityProgress,
      activityVisible,
      activityX,
    };
  });
}
