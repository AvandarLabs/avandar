import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./TeacherLearningCover.schema";

/** Stock preset identity for Teacher Learning Cover text slots. */
export const TEACHER_COVER_ITEM = "teacher-learning-cover";

/** Scaled stroke half-widths and board corner radius for Teacher Cover. */
export type CoverThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  personHalf: number;
  boardRadius: number;
};

/** Frame-sampled adult positions and practice gestures across `0..179`. */
export type CoverFramePose = {
  frame: number;
  teacherX: number;
  coverX: number;
  mentorX: number;
  responsibleX: number;
  practicing: boolean;
  teacherHandX: number;
  mentorHandX: number;
};

type CoverDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "entrance">;
  motionNeighbor?: TextSlotIdentity;
};

/** Diagnostic fields returned for unsupported Teacher Cover geometry. */
export type CoverSlotDiagnostic = Pick<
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

function _progress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "entrance",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled stroke half-widths and MentorBoard corner radius. */
export function getCoverThemeMetrics(
  theme: ResolvedVideoTheme,
): CoverThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personHalf: scales.stroke(PERSON_BASE_STROKE) / 2,
    boardRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Creates a non-text neighbor identity for Teacher Learning Cover. */
export function createCoverNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: TEACHER_COVER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/entrance motion diagnostics. */
export function getCoverSlotDiagnostic(
  options: Readonly<CoverDiagnosticOptions>,
): CoverSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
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
  if (!motionNeighbor || !motionKinds || motionKinds.length === 0) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples adult positions and practice hand targets across frames `0..179`. */
export function getCoverTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): CoverFramePose[] {
  const hero = theme.semantic.motion.hero;
  const isRehearsal = input.session.mode === "rehearsal";
  return LOOP_FRAMES.map((frame) => {
    const coverTravel =
      _progress(theme, "travel", frame, 24, hero) *
      (1 - _progress(theme, "travel", frame, 132, hero));
    const teacherTravel =
      _progress(theme, "travel", frame, 48, 24) *
      (1 - _progress(theme, "travel", frame, 104, 20));
    const teacherX = _mix(teacherTravel, 360, 660);
    const coverX = _mix(coverTravel, 55, 180);
    const gestureRamp = _progress(theme, "entrance", frame, 72, 32);
    const gesture = isRehearsal
      ? Math.sin(gestureRamp * Math.PI * 2) * 15
      : gestureRamp * 28;
    return {
      frame,
      teacherX,
      coverX,
      mentorX: 850,
      responsibleX: frame >= 42 && frame < 124 ? coverX : teacherX,
      practicing: frame >= 72 && frame <= 104,
      teacherHandX: 700 + gesture,
      mentorHandX: 810 - gesture,
    };
  });
}
