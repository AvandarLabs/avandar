import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { normalizeFiniteRange } from "../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { evaluateAffineRule } from "./evaluateAffineRule";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./LinkedParameterRehearsal.schema";

/** Stock preset identity for Linked Parameter Rehearsal text slots. */
export const LINKED_PARAMETER_REHEARSAL_ITEM = "linked-parameter-rehearsal";

/** Half-width of unscaled 1 px SVG strokes in Linked Parameter Rehearsal. */
export const REHEARSAL_UNIT_HALF_STROKE = 0.5;

/** Scaled ruler stroke half-width for Linked Parameter Rehearsal. */
export type RehearsalThemeMetrics = {
  rulerHalf: number;
};

/** Pointer positions, lane visibility, and evaluated values at one frame. */
export type RehearsalFramePose = {
  frame: number;
  introVisible: boolean;
  outputVisible: readonly boolean[];
  sourceValue: number;
  sourceX: number;
  outputValues: readonly number[];
  outputPointerX: readonly number[];
};

type RehearsalDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type RehearsalSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getTravelProgress(theme: ResolvedVideoTheme, frame: number): number {
  const { tempo } = theme.semantic.motion;
  const rawProgress =
    frame <= 102
      ? getMotionEasingProgressFromTheme({
          theme,
          kind: "travel",
          frame,
          startFrame: 36,
          authoredFrames: 48 * tempo,
        })
      : 1 -
        getMotionEasingProgressFromTheme({
          theme,
          kind: "travel",
          frame,
          startFrame: 102,
          authoredFrames: 42 * tempo,
        });
  return Math.min(1, Math.max(0, rawProgress));
}

function _toRulerX(value: number, min: number, max: number): number {
  return 380 + 270 * normalizeFiniteRange({ value, min, max });
}

/** Returns scaled ruler track stroke half-width from the active theme. */
export function getRehearsalThemeMetrics(
  theme: ResolvedVideoTheme,
): RehearsalThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return { rulerHalf: scales.stroke(theme.semantic.stroke.default) / 2 };
}

/** Creates a non-text neighbor identity for rehearsal geometry diagnostics. */
export function createRehearsalNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: LINKED_PARAMETER_REHEARSAL_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified reveal/travel easing diagnostics. */
export function getRehearsalSlotDiagnostic(
  options: Readonly<RehearsalDiagnosticOptions>,
): RehearsalSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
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

function _isRevealVisible(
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

function _buildFramePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  laneStep: number,
): RehearsalFramePose {
  const sourceValue = interpolateFiniteRange({
    from: input.source.baseline,
    to: input.source.trial,
    progress: _getTravelProgress(theme, frame),
  });
  const outputValues = input.outputs.map((output) => {
    return evaluateAffineRule({
      source: sourceValue,
      multiplier: output.multiplier,
      offset: output.offset,
    });
  });
  return {
    frame,
    introVisible: _isRevealVisible(theme, frame, 12, 20),
    outputVisible: input.outputs.map((_output, index) => {
      return _isRevealVisible(theme, frame, 16 + index * laneStep, 16);
    }),
    sourceValue,
    sourceX: _toRulerX(sourceValue, input.source.min, input.source.max),
    outputValues,
    outputPointerX: input.outputs.map((output, index) => {
      return _toRulerX(outputValues[index], output.min, output.max);
    }),
  };
}

/** Samples source/output values, pointers, and visibility over 180 frames. */
export function getRehearsalTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): RehearsalFramePose[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const laneStep = scales.scaleStagger(3);
  return LOOP_FRAMES.map((frame) => {
    return _buildFramePose(input, theme, frame, laneStep);
  });
}
