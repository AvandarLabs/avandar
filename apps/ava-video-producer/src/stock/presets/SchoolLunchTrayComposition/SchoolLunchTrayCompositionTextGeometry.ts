import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchoolLunchTrayComposition.schema";

/** Stock preset identity for School Lunch Tray Composition text slots. */
export const SCHOOL_LUNCH_ITEM = "school-lunch-tray-composition";

/** Half of the literal 1 px SVG stroke used on the outer tray table frame. */
export const SCHOOL_LUNCH_UNIT_HALF_STROKE = 0.5;

/** Settled vertical tray anchor shared by compartment slots and drawing. */
export const SCHOOL_LUNCH_BASE_TRAY_Y = 220;

/** Scaled stroke widths and radii derived from the active video theme. */
export type SchoolLunchThemeMetrics = {
  compartmentRadius: number;
  hairlineHalfStroke: number;
  defaultHalfStroke: number;
  emphasisHalfStroke: number;
  foodHalfStroke: number;
  personHalfStroke: number;
};

/** Frame visibility, tray elevation, food travel, and stroke emphasis. */
export type SchoolLunchFramePose = {
  frame: number;
  trayY: number;
  tallyVisible: boolean;
  emphasisHalfStroke: number;
  foodYs: readonly number[];
  foodMounted: readonly boolean[];
  utensilVisible: readonly boolean[];
};

type SchoolLunchDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "exit">;
  motionNeighbor?: TextSlotIdentity;
};

type SchoolLunchSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "exit",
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

/** Returns the horizontal center of learner `index` among `count` trays. */
export function getSchoolLunchLearnerX(index: number, count: number): number {
  return 480 + (index - (count - 1) / 2) * 150;
}

/** Returns scaled compartment radii and half-stroke widths from `theme`. */
export function getSchoolLunchThemeMetrics(
  theme: ResolvedVideoTheme,
): SchoolLunchThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke, corner } = theme.semantic;
  return {
    compartmentRadius: scales.corner(corner.cell),
    hairlineHalfStroke: scales.stroke(stroke.hairline) / 2,
    defaultHalfStroke: scales.stroke(stroke.default) / 2,
    emphasisHalfStroke: scales.stroke(stroke.emphasis) / 2,
    foodHalfStroke: scales.stroke(1.3) / 2,
    personHalfStroke: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for School Lunch diagnostics. */
export function createSchoolLunchNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SCHOOL_LUNCH_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified motion easing diagnostics. */
export function getSchoolLunchSlotDiagnostic(
  options: Readonly<SchoolLunchDiagnosticOptions>,
): SchoolLunchSlotDiagnostic | undefined {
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
  if (!motionKinds?.length || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _buildPoseAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  staggerStep: number,
): SchoolLunchFramePose {
  const { motion, stroke } = theme.semantic;
  const shapeScales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const trayProgress = _getProgress(theme, "travel", frame, 88, 20);
  const emphasis =
    _getProgress(theme, "travel", frame, 88, motion.press) *
    (1 - _getProgress(theme, "travel", frame, 100, motion.press));
  const foodYs = input.plannedComponents.map((_component, index) => {
    const start = 36 + index * staggerStep;
    return _mix(_getProgress(theme, "travel", frame, start, 12), -16, 34);
  });
  const foodMounted = input.plannedComponents.map((_component, index) => {
    return frame >= 36 + index * 12;
  });
  const utensilVisible = input.plannedComponents.map((_component, index) => {
    const start = 36 + index * staggerStep;
    const end = 50 + index * staggerStep;
    const fade = _getProgress(
      theme,
      "exit",
      frame,
      48 + index * staggerStep,
      2,
    );
    return frame >= start && frame < end && 1 - fade > 0;
  });
  return {
    frame,
    trayY: _mix(trayProgress, 244, SCHOOL_LUNCH_BASE_TRAY_Y),
    tallyVisible: frame >= 108,
    emphasisHalfStroke:
      shapeScales.stroke(_mix(emphasis, stroke.hairline, stroke.default)) / 2,
    foodYs,
    foodMounted,
    utensilVisible,
  };
}

/** Samples tray travel, food drop, utensil visibility, and emphasis poses. */
export function getSchoolLunchTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SchoolLunchFramePose[] {
  const motionScales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const staggerStep = motionScales.scaleStagger(12);
  return LOOP_FRAMES.map((frame) => {
    return _buildPoseAtFrame(input, theme, frame, staggerStep);
  });
}
