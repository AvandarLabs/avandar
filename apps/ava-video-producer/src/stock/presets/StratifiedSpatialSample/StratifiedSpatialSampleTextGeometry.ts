import { makeVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./StratifiedSpatialSample.schema";

/** Stock preset identity for Stratified Spatial Sample text slots. */
export const STRATIFIED_SPATIAL_SAMPLE_ITEM = "stratified-spatial-sample";

/** Motion easing kinds animating Stratified Spatial Sample geometry. */
export type StratifiedMotionKind = "entrance" | "travel";

/** Scaled stroke half-widths for Stratified Spatial Sample geometry. */
export type StratifiedThemeMetrics = {
  outlineHalf: number;
  unitHalf: number;
};

/** Per-frame visibility, stem lift, and summary counts across 180 frames. */
export type StratifiedFramePose = {
  frame: number;
  boundaryVisible: boolean;
  calloutVisible: boolean;
  liftProgress: number;
  selectedLift: number;
  displayedCounts: readonly [number, number, number];
  countOpacities: readonly [number, number, number];
};

/** Geometry diagnostic fields attached to a stratified sample text slot. */
export type StratifiedSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type StratifiedDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly StratifiedMotionKind[];
  motionNeighbor?: TextSlotIdentity;
  questionRole?: Readonly<ResolvedTypeStyle>;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const UNIT_HALF_STROKE = 0.5;
const BOUNDARY_START_FRAME = 18;
const LIFT_START_FRAME = 36;
const LIFT_DURATION_FRAMES = 72;
const COUNT_START_FRAME = 108;
const COUNT_DURATION_FRAMES = 28;

/** Returns scaled stroke half-widths for Stratified Spatial Sample shapes. */
export function getStratifiedThemeMetrics(
  theme: ResolvedVideoTheme,
): StratifiedThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    unitHalf: UNIT_HALF_STROKE,
  };
}

/** Creates a non-text neighbor identity for stratified sample diagnostics. */
export function createStratifiedNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: STRATIFIED_SPATIAL_SAMPLE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns differential text-effect, rough-shape, or uncertified entrance/travel
 * easing diagnostics for a stratified sample slot.
 */
export function getStratifiedSlotDiagnostic(
  options: Readonly<StratifiedDiagnosticOptions>,
): StratifiedSlotDiagnostic | undefined {
  const {
    theme,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
    questionRole,
  } = options;
  if (
    questionRole &&
    ((questionRole.textShadow && questionRole.textShadow.alpha > 0) ||
      (questionRole.glow && questionRole.glow.opacity > 0))
  ) {
    return {
      unsupportedGeometry: "text-effect",
      unsupportedGeometryField: "text.graphic.question",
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

type CountTriple = readonly [number, number, number];

function _mapCountTriple(
  triple: CountTriple,
  transform: (value: number, index: number) => number,
): CountTriple {
  return [
    transform(triple[0], 0),
    transform(triple[1], 1),
    transform(triple[2], 2),
  ];
}

function _sampleCountTriple(
  frame: number,
  totals: CountTriple,
  listStagger: number,
  theme: ResolvedVideoTheme,
): {
  displayedCounts: CountTriple;
  countOpacities: CountTriple;
} {
  const displayedCounts = _mapCountTriple(totals, (quantity, index) => {
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: COUNT_START_FRAME + index * listStagger,
      authoredFrames: COUNT_DURATION_FRAMES,
    });
    return Math.round(quantity * progress);
  });
  const countOpacities = _mapCountTriple(totals, (_quantity, index) => {
    return getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: COUNT_START_FRAME + index * listStagger,
      authoredFrames: theme.semantic.motion.panel,
    });
  });
  return { displayedCounts, countOpacities };
}

function _sampleStratifiedPose(
  frame: number,
  totals: readonly [number, number, number],
  listStagger: number,
  theme: ResolvedVideoTheme,
): StratifiedFramePose {
  const { motion } = theme.semantic;
  const boundaryEntrance = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame,
    startFrame: BOUNDARY_START_FRAME,
    authoredFrames: motion.hero,
  });
  const boundaryReveal = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: BOUNDARY_START_FRAME,
    authoredFrames: motion.hero,
  });
  const liftProgress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: LIFT_START_FRAME,
    authoredFrames: LIFT_DURATION_FRAMES,
  });
  const { displayedCounts, countOpacities } = _sampleCountTriple(
    frame,
    totals,
    listStagger,
    theme,
  );
  return {
    frame,
    boundaryVisible: boundaryEntrance > 0 || boundaryReveal > 0,
    calloutVisible: boundaryEntrance > 0,
    liftProgress,
    selectedLift: 14 * liftProgress,
    displayedCounts,
    countOpacities,
  };
}

/** Samples boundary visibility, stem lift, and counts across 180 frames. */
export function getStratifiedTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedFramePose[] {
  const { scaleStagger } = makeVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const listStagger = scaleStagger(theme.semantic.motion.stagger.list);
  const selectedCount = input.selectedSiteIds.length;
  const eligibleCount = input.sites.length;
  const totals: readonly [number, number, number] = [
    selectedCount,
    eligibleCount,
    eligibleCount - selectedCount,
  ];
  return LOOP_FRAMES.map((frame) => {
    return _sampleStratifiedPose(frame, totals, listStagger, theme);
  });
}
