import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ContourSedimentRetention.schema";

/** Stock preset identity for Contour Sediment Retention text slots. */
export const CONTOUR_SEDIMENT_ITEM = "contour-sediment-retention";

/** Half-width of unscaled 1 px SVG strokes in Contour Sediment Retention. */
export const CONTOUR_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths for Contour Sediment Retention geometry. */
export type ContourThemeMetrics = Readonly<{
  defaultHalf: number;
  emphasisHalf: number;
}>;

/** Treatment and sediment ribbon geometry sampled at one animation frame. */
export type ContourFramePose = Readonly<{
  frame: number;
  treatmentX: number;
  treatmentY: number;
  retainedX: number;
  retainedY: number;
  exportedX: number;
  exportedY: number;
  ribbonHeight: number;
}>;

/** 2D SVG point in authored viewBox coordinates. */
export type ContourPoint = Readonly<{ x: number; y: number }>;

/** Geometry diagnostic fields attached to a contour sediment text slot. */
export type ContourSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ContourDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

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

function _sampleContourPose(
  theme: ResolvedVideoTheme,
  frame: number,
  retainedWidth: number,
): ContourFramePose {
  const place = _travelProgress(theme, frame, 36, 24);
  const travel = _travelProgress(theme, frame, 60, 30);
  const bypass = _travelProgress(theme, frame, 60, 10);
  const outflow = _travelProgress(theme, frame, 70, 20);
  const settle = _travelProgress(theme, frame, 90, theme.semantic.motion.hero);
  return {
    frame,
    treatmentX: 300 + (510 - 300) * place,
    treatmentY: 155 + (275 - 155) * place,
    retainedX: 140 + (510 - retainedWidth - 140) * travel,
    retainedY: 195 + (310 - 195) * travel,
    exportedX: frame < 70 ? 300 + 50 * bypass : 350 + 420 * outflow,
    exportedY: frame < 70 ? 238 + 112 * bypass : 350 + 15 * outflow,
    ribbonHeight: 8 + 16 * settle,
  };
}

/** Returns scaled stroke half-widths from the active theme. */
export function getContourThemeMetrics(
  theme: ResolvedVideoTheme,
): ContourThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
  };
}

/** Creates a non-text neighbor identity for contour geometry diagnostics. */
export function createContourNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONTOUR_SEDIMENT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getContourSlotDiagnostic(
  options: Readonly<ContourDiagnosticOptions>,
): ContourSlotDiagnostic | undefined {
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

/** Samples treatment and ribbon poses across all 180 authored loop frames. */
export function getContourTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ContourFramePose[] {
  const retainedWidth =
    (160 * input.sediment.retainedKg) / input.sediment.mobilizedKg;
  return LOOP_FRAMES.map((frame) => {
    return _sampleContourPose(theme, frame, retainedWidth);
  });
}
