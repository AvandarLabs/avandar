import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { normalizeFiniteRange } from "../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { evaluateAffineRule } from "./evaluateAffineRule";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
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

type RehearsalSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});
const NEWTON_STEPS = Array.from({ length: 8 }, (_unused, index) => {
  return index;
});
const BISECTION_STEPS = Array.from({ length: 24 }, (_unused, index) => {
  return index;
});

function _evalCubic(first: number, second: number, progress: number): number {
  const linear = 3 * first;
  const quadratic = 3 * (second - first) - linear;
  const cubic = 1 - linear - quadratic;
  return ((cubic * progress + quadratic) * progress + linear) * progress;
}

function _evalCubicSlope(
  first: number,
  second: number,
  progress: number,
): number {
  const linear = 3 * first;
  const quadratic = 3 * (second - first) - linear;
  const cubic = 1 - linear - quadratic;
  return (3 * cubic * progress + 2 * quadratic) * progress + linear;
}

function _solveMotionBezier(x1: number, x2: number, target: number): number {
  const newton = NEWTON_STEPS.reduce<{
    progress: number;
    status: "running" | "converged" | "stopped";
  }>(
    (state) => {
      if (state.status !== "running") {
        return state;
      }
      const error = _evalCubic(x1, x2, state.progress) - target;
      if (Math.abs(error) < 1e-6) {
        return { progress: state.progress, status: "converged" };
      }
      const slope = _evalCubicSlope(x1, x2, state.progress);
      if (Math.abs(slope) < 1e-6) {
        return { progress: state.progress, status: "stopped" };
      }
      return { progress: state.progress - error / slope, status: "running" };
    },
    { progress: target, status: "running" },
  );
  if (newton.status === "converged") {
    return newton.progress;
  }
  return BISECTION_STEPS.reduce<{
    low: number;
    high: number;
    progress: number;
  }>(
    (state) => {
      if (state.high - state.low <= 1e-6) {
        return state;
      }
      const isBelow = _evalCubic(x1, x2, state.progress) < target;
      const low = isBelow ? state.progress : state.low;
      const high = isBelow ? state.high : state.progress;
      return { low, high, progress: (low + high) / 2 };
    },
    { low: 0, high: 1, progress: target },
  ).progress;
}

function _evalMotionEasingToken(
  token: EasingValue | undefined,
  rawProgress: number,
): number {
  if (rawProgress <= 0) {
    return 0;
  }
  if (rawProgress >= 1 || token === undefined) {
    return 1;
  }
  if ("powerInOut" in token) {
    const exponent = token.powerInOut;
    return rawProgress < 0.5
      ? 2 ** (exponent - 1) * rawProgress ** exponent
      : 1 - (-2 * rawProgress + 2) ** exponent / 2;
  }
  const [x1, y1, x2, y2] = token;
  return _evalCubic(y1, y2, _solveMotionBezier(x1, x2, rawProgress));
}

function _getTravelProgress(theme: ResolvedVideoTheme, frame: number): number {
  const { motion } = theme.semantic;
  const token =
    motion.easingProfile === "authored"
      ? motion.travel.easing
      : motion.easingProfiles[motion.easingProfile];
  const rawProgress =
    frame <= 102
      ? _evalMotionEasingToken(
          token,
          Math.min(1, Math.max(0, (frame - 36) / 48)),
        )
      : 1 -
        _evalMotionEasingToken(
          token,
          Math.min(1, Math.max(0, (frame - 102) / 42)),
        );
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
  options: Readonly<{
    theme: ResolvedVideoTheme;
    shapeNeighbor?: TextSlotIdentity;
    motionNeighbor: TextSlotIdentity;
  }>,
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
