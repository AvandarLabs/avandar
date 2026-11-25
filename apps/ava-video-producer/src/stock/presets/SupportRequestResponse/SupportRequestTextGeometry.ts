import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SupportRequestResponse.schema";

/** Stock preset identity for Support Request Response text slots. */
export const SUPPORT_ITEM = "support-request-response";
/** Half of the literal 1 px stroke on speech bubbles and tails. */
export const SUPPORT_UNIT_HALF_STROKE = 0.5;
/** Exact miter-join bottom y of the `l15 18 l15 -18` speech bubble tails. */
export const SUPPORT_TAIL_MITER_BOTTOM =
  199 + SUPPORT_UNIT_HALF_STROKE * (Math.hypot(15, 18) / 15);
/** Scale factor applied by `PersonGlyph` when `size = 76`. */
export const SUPPORT_PERSON_SCALE = 76 / 48;

/** Axis-aligned 2D rectangle used for line-band and shape clearance. */
export type SupportBox = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Scaled stroke half-widths and speech-bubble panel corner radius. */
export type SupportThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  personStrokeHalf: number;
  panelRadius: number;
};

/** Layer visibility and colleague join coordinates at one loop frame. */
export type SupportFramePose = {
  frame: number;
  requestVisible: boolean;
  responseVisible: boolean;
  worktableVisible: boolean;
  participantsVisible: boolean;
  sharedVisible: boolean;
  chairVisible: boolean;
  colleagueX: number;
  chairX: number;
  handX: number;
  handY: number;
};

type SupportEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type SupportDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

type SupportSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths and bubble corner radius from theme. */
export function getSupportThemeMetrics(
  theme: ResolvedVideoTheme,
): SupportThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personStrokeHalf: (scales.stroke(2.5) / 2) * SUPPORT_PERSON_SCALE,
    panelRadius: scales.corner(theme.semantic.corner.panel),
  };
}

/** Returns whether two open 1D coordinate intervals overlap. */
export function doSupportIntervalsOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

/** Creates a non-text neighbor identity for support-request diagnostics. */
export function createSupportNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SUPPORT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Clamps a rectangle from four explicit edges with a 0.01 px minimum span. */
export function createSupportBounds(
  edges: Readonly<SupportEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getSupportSlotDiagnostic(
  options: Readonly<SupportDiagnosticOptions>,
): SupportSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionNeighbor,
    motionKinds = ["travel", "reveal"],
  } = options;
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
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _getRevealRamp(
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

function _getTravelRamp(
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

function _getFramePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
): SupportFramePose {
  const { motion } = theme.semantic;
  const revealDuration = motion.reveal.duration ?? motion.panel;
  const isJoins = input.response.state === "joins";
  const join = isJoins ? _getTravelRamp(theme, frame, 97, 20) : 0;
  const grab = isJoins ? _getTravelRamp(theme, frame, 89, motion.whip) : 0;
  const reach = isJoins ? _getTravelRamp(theme, frame, 117, motion.sheet) : 0;
  const colleagueX = 780 + (670 - 780) * join;
  const chairX = 780 + (650 - 780) * join;
  const grabbedX = 760 + (chairX + 55 - 760) * grab;
  const grabbedY = 345 + (375 - 345) * grab;
  const requestOpacity =
    _getRevealRamp(theme, frame, 12, revealDuration) *
    (input.showRequestAtHold ? 1 : 1 - _getRevealRamp(theme, frame, 130, 1));
  return {
    frame,
    requestVisible: requestOpacity > 0,
    responseVisible: _getRevealRamp(theme, frame, 43, 20) > 0,
    worktableVisible: _getRevealRamp(theme, frame, 16, revealDuration) > 0,
    participantsVisible: _getRevealRamp(theme, frame, 12, revealDuration) > 0,
    sharedVisible:
      isJoins && _getRevealRamp(theme, frame, 131, motion.whip) > 0,
    chairVisible:
      isJoins &&
      frame > 89 &&
      _getRevealRamp(theme, frame, 89, motion.whip) > 0,
    colleagueX,
    chairX,
    handX: grabbedX + (570 - grabbedX) * reach,
    handY: grabbedY + (365 - grabbedY) * reach,
  };
}

function _buildPoseKey(pose: Readonly<SupportFramePose>): string {
  return [
    pose.requestVisible,
    pose.responseVisible,
    pose.worktableVisible,
    pose.participantsVisible,
    pose.sharedVisible,
    pose.chairVisible,
    pose.colleagueX,
    pose.chairX,
    pose.handX,
    pose.handY,
  ].join("|");
}

/** Evaluates deduplicated motion and visibility snapshots across 0..179. */
export function getSupportTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SupportFramePose[] {
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const pose = _getFramePose(input, theme, frame);
    const key = _buildPoseKey(pose);
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}
