import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Work Decomposition text slots. */
export const WORK_DECOMPOSITION_ITEM = "work-decomposition";

/** Scaled piece-border stroke half-width for Work Decomposition. */
export type WorkThemeMetrics = {
  pieceStrokeHalf: number;
};

/** Visibility, separation ramp, and live parent label y across 180 frames. */
export type WorkFramePose = {
  frame: number;
  introVisible: boolean;
  piecesVisible: boolean;
  separation: number;
  parentY: number;
};

type WorkDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type WorkSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getRevealProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled piece stroke half-width from the active theme. */
export function getWorkThemeMetrics(
  theme: ResolvedVideoTheme,
): WorkThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    pieceStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
  };
}

/** Creates a non-text neighbor identity for Work Decomposition diagnostics. */
export function createWorkNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: WORK_DECOMPOSITION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified reveal easing diagnostics. */
export function getWorkSlotDiagnostic(
  options: Readonly<WorkDiagnosticOptions>,
): WorkSlotDiagnostic | undefined {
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
    kinds: ["reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples intro, piece crossfade, and separation across 180 loop frames. */
export function getWorkTimelineFromTheme(
  theme: ResolvedVideoTheme,
): WorkFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    const introVisible = _getRevealProgress(theme, frame, 12, 26) > 0;
    const piecesVisible =
      introVisible && _getRevealProgress(theme, frame, 38, 2) > 0;
    const separation = _getRevealProgress(theme, frame, 86, 38);
    return {
      frame,
      introVisible,
      piecesVisible,
      separation,
      parentY: 340 + (120 - 340) * separation,
    };
  });
}
