import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { normalizeFiniteRange } from "../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./UncertaintyUnfold.schema";

/** Stock preset identity for Uncertainty Unfold text slots. */
export const UNCERTAINTY_UNFOLD_ITEM = "uncertainty-unfold";

/** Scaled axis and reference-blade stroke half-widths. */
export type UncertaintyThemeMetrics = {
  axisStrokeHalf: number;
  referenceBladeHalf: number;
};

/** Fixed axis positions derived from the authored estimate and reference. */
export type UncertaintyAxisPositions = {
  pointX: number;
  lowerX: number;
  upperX: number;
  referenceX?: number;
};

/** Interval unfold and visibility state at one loop frame. */
export type UncertaintyFramePose = {
  frame: number;
  introVisible: boolean;
  unfold: number;
  left: number;
  right: number;
  referenceProgress: number;
  interpretationVisible: boolean;
};

type UncertaintyDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type UncertaintySlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "reveal" | "travel",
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

function _scaleAxisValue(input: Readonly<Input>, value: number): number {
  return (
    100 +
    760 *
      normalizeFiniteRange({
        value,
        min: input.axis.min,
        max: input.axis.max,
      })
  );
}

/** Returns fixed axis x-coordinates for point, bounds, and reference. */
export function getUncertaintyAxisPositions(
  input: Readonly<Input>,
): UncertaintyAxisPositions {
  return {
    pointX: _scaleAxisValue(input, input.estimate.point),
    lowerX: _scaleAxisValue(input, input.estimate.lower),
    upperX: _scaleAxisValue(input, input.estimate.upper),
    referenceX: input.reference
      ? _scaleAxisValue(input, input.reference.value)
      : undefined,
  };
}

/** Returns scaled axis and reference-blade stroke half-widths from theme. */
export function getUncertaintyThemeMetrics(
  theme: ResolvedVideoTheme,
): UncertaintyThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    axisStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    referenceBladeHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
  };
}

/** Creates a non-text neighbor identity for Uncertainty Unfold diagnostics. */
export function createUncertaintyNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: UNCERTAINTY_UNFOLD_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getUncertaintySlotDiagnostic(
  options: Readonly<UncertaintyDiagnosticOptions>,
): UncertaintySlotDiagnostic | undefined {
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal", "travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples interval unfold and reference arrival across 180 frames. */
export function getUncertaintyTimelineFromTheme(
  positions: Readonly<UncertaintyAxisPositions>,
  theme: ResolvedVideoTheme,
): UncertaintyFramePose[] {
  const { motion } = theme.semantic;
  const revealFrames = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const introVisible = _getProgress(theme, "reveal", frame, 12, 20) > 0;
    const unfold = _getProgress(theme, "travel", frame, 38, 48);
    const referenceProgress = _getProgress(theme, "reveal", frame, 90, 24);
    const interpretationVisible =
      introVisible &&
      _getProgress(theme, "reveal", frame, 108, revealFrames) > 0;
    return {
      frame,
      introVisible,
      unfold,
      left: positions.pointX + (positions.lowerX - positions.pointX) * unfold,
      right: positions.pointX + (positions.upperX - positions.pointX) * unfold,
      referenceProgress,
      interpretationVisible,
    };
  });
}
