import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ScopeAperture.schema";

/** Stock preset identity for Scope Aperture text slots. */
export const SCOPE_ITEM = "scope-aperture";
/** Half horizontal span of the topic rule `M-38 -20 H38`. */
export const SCOPE_RULE_HALF_SPAN = 38;
/** Local y-offset of each topic's horizontal rule above its baseline. */
export const SCOPE_RULE_OFFSET_Y = -20;

/** Axis-aligned 2D rectangle used for line-band and aperture clearance. */
export type ScopeBox = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Scaled stroke half-width and aperture corner radius from the theme. */
export type ScopeThemeMetrics = {
  defaultHalf: number;
  cellRadius: number;
};

/** Initial and settled coordinates for one authored topic. */
export type ScopeTopicEndpoints = {
  initialX: number;
  initialY: number;
  finalX: number;
  finalY: number;
  membershipIndex: number;
};

/** Visibility and live position of one topic at a single frame. */
export type ScopeTopicFramePose = {
  visible: boolean;
  x: number;
  y: number;
};

/** Visibility and contracting aperture state across one loop frame. */
export type ScopeFrameSnapshot = {
  frame: number;
  contraction: number;
  apertureVisible: boolean;
  headingVisible: boolean;
  questionVisible: boolean;
  insideVisible: boolean;
  outsideVisible: boolean;
  topics: ScopeTopicFramePose[];
};

type ScopeEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type ScopeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type ScopeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-width and aperture cell corner radius. */
export function getScopeThemeMetrics(
  theme: ResolvedVideoTheme,
): ScopeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    cellRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Returns whether two open 1D coordinate intervals overlap. */
export function doScopeIntervalsOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

/** Creates a non-text neighbor identity for scope-aperture diagnostics. */
export function createScopeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SCOPE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Clamps a rectangle from four explicit edges with a 0.01 px minimum span. */
export function createScopeBounds(
  edges: Readonly<ScopeEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getScopeSlotDiagnostic(
  options: Readonly<ScopeDiagnosticOptions>,
): ScopeSlotDiagnostic | undefined {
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
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Returns the contracting aperture rectangle at a progress in `[0, 1]`. */
export function getScopeApertureRect(contraction: number): StockTextRectangle {
  return {
    x: 60 + (240 - 60) * contraction,
    y: 140 + (150 - 140) * contraction,
    width: 840 + (480 - 840) * contraction,
    height: 380 + (360 - 380) * contraction,
  };
}

/** Computes initial and settled coordinates for one authored topic. */
export function getScopeTopicEndpoints(
  input: Readonly<Input>,
  index: number,
): ScopeTopicEndpoints {
  const topic = input.topics[index];
  const membershipIndex = input.topics.slice(0, index).filter((candidate) => {
    return candidate.included === topic.included;
  }).length;
  return {
    initialX: index % 2 === 0 ? 260 : 700,
    initialY: 215 + Math.floor(index / 2) * 120,
    finalX: topic.included ? 480 : membershipIndex % 2 === 0 ? 130 : 830,
    finalY: topic.included
      ? 326 + membershipIndex * 70
      : 200 + Math.floor(membershipIndex / 2) * 110,
    membershipIndex,
  };
}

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

function _getTopicPoseAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  endpoints: readonly ScopeTopicEndpoints[],
  frame: number,
  contraction: number,
): ScopeTopicFramePose[] {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const revealDuration = motion.reveal.duration ?? motion.panel;
  const step = scaleStagger(motion.stagger.list);
  const excludedFade = _getRevealProgress(theme, frame, 96, 24);
  return input.topics.map((topic, index) => {
    const endpoint = endpoints[index];
    const entry = _getRevealProgress(
      theme,
      frame,
      12 + index * step,
      revealDuration,
    );
    const keep =
      topic.included || input.showExcludedTopics ? 1 : 1 - excludedFade;
    return {
      visible: entry * keep > 0,
      x:
        endpoint.initialX + (endpoint.finalX - endpoint.initialX) * contraction,
      y:
        endpoint.initialY + (endpoint.finalY - endpoint.initialY) * contraction,
    };
  });
}

function _buildSnapshotKey(snapshot: Readonly<ScopeFrameSnapshot>): string {
  const topicFlags = snapshot.topics
    .map((topic) => {
      return topic.visible ? "1" : "0";
    })
    .join("");
  return `${snapshot.contraction}|${snapshot.apertureVisible}|${snapshot.headingVisible}|${snapshot.questionVisible}|${snapshot.insideVisible}|${snapshot.outsideVisible}|${topicFlags}`;
}

function _createFrameSnapshot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  endpoints: readonly ScopeTopicEndpoints[],
  frame: number,
): ScopeFrameSnapshot {
  const revealDuration =
    theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel;
  const contraction = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 36,
    authoredFrames: 72,
  });
  return {
    frame,
    contraction,
    apertureVisible: _getRevealProgress(theme, frame, 20, 16) > 0,
    headingVisible:
      _getRevealProgress(theme, frame, 12, revealDuration) *
        (1 - _getRevealProgress(theme, frame, 72, 24)) >
      0,
    questionVisible: _getRevealProgress(theme, frame, 84, 24) > 0,
    insideVisible: _getRevealProgress(theme, frame, 96, revealDuration) > 0,
    outsideVisible: _getRevealProgress(theme, frame, 108, revealDuration) > 0,
    topics: _getTopicPoseAtFrame(input, theme, endpoints, frame, contraction),
  };
}

/** Evaluates deduplicated aperture contraction and visibility snapshots. */
export function getScopeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ScopeFrameSnapshot[] {
  const endpoints = input.topics.map((_topic, index) => {
    return getScopeTopicEndpoints(input, index);
  });
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const snapshot = _createFrameSnapshot(input, theme, endpoints, frame);
    const key = _buildSnapshotKey(snapshot);
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [snapshot];
  });
}
