import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PracticeToWorkSample.schema";

/** Stock preset identity for Practice To Work Sample text slots. */
export const PRACTICE_ITEM = "practice-to-work-sample";

/** Half of the literal 1 px SVG stroke used on plain borders and ticks. */
export const PRACTICE_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke halves and artifact corner radii from the active theme. */
export type PracticeThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  hairlineHalf: number;
  deskHalf: number;
  benchHalf: number;
  clampHalf: number;
  personStrokeHalf: number;
  sheetCorner: number;
  fabricCorner: number;
};

/** Learner, furniture, artifact, and tool poses at one loop frame. */
export type PracticeFramePose = {
  frame: number;
  transfer: number;
  learnerX: number;
  practiceX: number;
  practiceY: number;
  benchX: number;
  practiceMounted: boolean;
  practiceProgress: number;
  applicationProgress: number;
  isMeasuring: boolean;
  isApplication: boolean;
  origin: number;
  rulerY: number;
  pencilX: number;
};

type PracticeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type PracticeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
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

/** Returns scaled stroke halves and workpiece corner radii from the theme. */
export function getPracticeThemeMetrics(
  theme: ResolvedVideoTheme,
): PracticeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    deskHalf: scales.stroke(6) / 2,
    benchHalf: scales.stroke(7) / 2,
    clampHalf: scales.stroke(6) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
    sheetCorner: scales.corner(2),
    fabricCorner: scales.corner(14),
  };
}

/** Creates a non-text neighbor identity for practice geometry diagnostics. */
export function createPracticeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PRACTICE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel easing diagnostics. */
export function getPracticeSlotDiagnostic(
  options: Readonly<PracticeDiagnosticOptions>,
): PracticeSlotDiagnostic | undefined {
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

/** Samples learner, desk, bench, artifacts, and measuring tools on 0..179. */
export function getPracticeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PracticeFramePose[] {
  const { motion } = theme.semantic;
  return LOOP_FRAMES.map((frame) => {
    const transfer = _getTravelProgress(theme, frame, 56, 22);
    const isApplication = frame >= 78;
    const at = isApplication ? 82 : 24;
    const origin = isApplication ? 620 : 400;
    const toolProgress = _getTravelProgress(theme, frame, at + 8, motion.hero);
    const rulerProgress = _getTravelProgress(theme, frame, at, motion.whip);
    return {
      frame,
      transfer,
      learnerX: _mix(transfer, 330, 550),
      practiceX: _mix(transfer, 370, 100),
      practiceY: _mix(transfer, 270, 320),
      benchX: _mix(transfer, 640, 570),
      practiceMounted: input.showFirstArtifactAtHold || frame < 112,
      practiceProgress: _getTravelProgress(theme, frame, 32, motion.hero),
      applicationProgress: _getTravelProgress(theme, frame, 90, motion.hero),
      isMeasuring:
        (frame >= 24 && frame <= 54) || (frame >= 82 && frame <= 112),
      isApplication,
      origin,
      rulerY: _mix(rulerProgress, 275, 330),
      pencilX: origin + input.task.value * 12 * toolProgress,
    };
  });
}
