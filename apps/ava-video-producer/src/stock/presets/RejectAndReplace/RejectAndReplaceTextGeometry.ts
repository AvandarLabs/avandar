import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Reject and Replace text slots. */
export const REJECT_AND_REPLACE_ITEM = "reject-and-replace";

/** Half of the literal 1 px SVG stroke on panels and the central slot. */
export const REJECT_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths, cap outset, and corner radii from theme. */
export type RejectThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  edgeHalf: number;
  edgeCapOutset: number;
  panelRadius: number;
  slotRadius: number;
};

/** Visibility and option card geometry for Reject and Replace at one frame. */
export type RejectFramePose = {
  frame: number;
  criterionVisible: boolean;
  centralSlotVisible: boolean;
  linkVisible: boolean;
  rejectedVisible: boolean;
  replacementVisible: boolean;
  rejectedMarkVisible: boolean;
  replacementBracketVisible: boolean;
  rejectedDecisionVisible: boolean;
  replacementDecisionVisible: boolean;
  rejectedReasonVisible: boolean;
  replacementReasonVisible: boolean;
  rejectedX: number;
  rejectedWidth: number;
  replacementX: number;
};

type RejectDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  edgeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type RejectSlotDiagnostic = Pick<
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
  kind: "travel" | "reveal",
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

/** Returns scaled stroke half-widths, edge cap outset, and corner radii. */
export function getRejectThemeMetrics(
  theme: ResolvedVideoTheme,
): RejectThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke, corner } = theme.semantic;
  const edge = theme.components.Edge;
  const edgeHalf = scales.stroke(edge.strokeWidth) / 2;
  return {
    defaultHalf: scales.stroke(stroke.default) / 2,
    emphasisHalf: scales.stroke(stroke.emphasis) / 2,
    edgeHalf,
    edgeCapOutset: edge.cap === "butt" ? 0 : edgeHalf,
    panelRadius: scales.corner(corner.panel),
    slotRadius: scales.corner(22),
  };
}

/** Creates a non-text neighbor identity for Reject and Replace diagnostics. */
export function createRejectNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: REJECT_AND_REPLACE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal motion diagnostics. */
export function getRejectSlotDiagnostic(
  options: Readonly<RejectDiagnosticOptions>,
): RejectSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, edgeNeighbor, motionNeighbor } =
    options;
  if (theme.semantic.sketch.box.roughness > 0) {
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
  if (edgeNeighbor && theme.components.Edge.sketch.roughness > 0) {
    return {
      unsupportedGeometry: "rough-edge",
      unsupportedGeometryField: "components.Edge.sketch",
      unsupportedNeighbors: [edgeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples option travel, shrinking width, and label visibility per frame. */
export function getRejectTimelineFromTheme(
  theme: ResolvedVideoTheme,
): RejectFramePose[] {
  const { motion } = theme.semantic;
  const revealAuthored = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const move = _getProgress(theme, "travel", frame, 48, 30);
    const rejectedEntry = _getProgress(theme, "travel", frame, 12, 18);
    const replacementEntry = _getProgress(theme, "travel", frame, 78, 30);
    const linkVisible =
      _getProgress(theme, "reveal", frame, 108, revealAuthored) > 0;
    const rejectedReasonReveal =
      _getProgress(theme, "reveal", frame, 60, revealAuthored) > 0;
    return {
      frame,
      criterionVisible:
        _getProgress(theme, "reveal", frame, 12, motion.hero) > 0,
      centralSlotVisible:
        _getProgress(theme, "reveal", frame, 18, motion.hero) > 0,
      linkVisible,
      rejectedVisible: rejectedEntry > 0,
      replacementVisible: replacementEntry > 0,
      rejectedMarkVisible:
        rejectedEntry > 0 &&
        _getProgress(theme, "reveal", frame, 36, revealAuthored) > 0,
      replacementBracketVisible: replacementEntry > 0 && linkVisible,
      rejectedDecisionVisible: rejectedEntry > 0 && move > 0,
      replacementDecisionVisible: replacementEntry > 0 && linkVisible,
      rejectedReasonVisible: rejectedEntry > 0 && rejectedReasonReveal,
      replacementReasonVisible: replacementEntry > 0 && linkVisible,
      rejectedX: _mix(move, 480, 156),
      rejectedWidth: _mix(move, 320, 296),
      replacementX: _mix(replacementEntry, 1000, 480),
    };
  });
}
