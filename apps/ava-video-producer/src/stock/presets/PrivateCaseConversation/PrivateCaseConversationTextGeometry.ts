import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./PrivateCaseConversation.schema";

/** Stock preset identity for Private Case Conversation text slots. */
export const PRIVATE_CASE_ITEM = "private-case-conversation";

/** Scaled stroke half-widths and room corner radius from the active theme. */
export type PrivateCaseThemeMetrics = {
  roomHalf: number;
  roomRadius: number;
  heavyHalf: number;
  jambHalf: number;
  doorHalf: number;
  personHalf: number;
};

/** Supporter position, partition closure, and waiting opacity at one frame. */
export type PrivateCaseFramePose = {
  frame: number;
  travel: number;
  supporterX: number;
  supporterY: number;
  isWalking: boolean;
  closure: number;
  waitingOpacity: number;
};

/** 2D point in authored Private Case Conversation viewBox coordinates. */
export type PrivateCasePoint = Readonly<{ x: number; y: number }>;

/** Primitive category for differential conversation obstacle attribution. */
export type PrivateCaseObstacleKind = "plain" | "box" | "shape";

/** Motion curve kind driving an animated conversation obstacle. */
export type PrivateCaseMotionKind = "travel" | "entrance" | "reveal";

/** Axis-aligned box obstacle tagged with sketch and motion sources. */
export type PrivateCaseBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: PrivateCaseObstacleKind;
  motions: readonly PrivateCaseMotionKind[];
}>;

/** Convex polygon obstacle tagged with sketch and motion sources. */
export type PrivateCasePolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly PrivateCasePoint[];
  kind: PrivateCaseObstacleKind;
  motions: readonly PrivateCaseMotionKind[];
}>;

/** Box or convex polygon obstacle tagged with sketch and motion sources. */
export type PrivateCaseObstacle =
  | PrivateCaseBoxObstacle
  | PrivateCasePolygonObstacle;

/** Diagnostic attribution payload attached to a conversation text slot. */
export type PrivateCaseSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type PrivateCaseDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds: readonly PrivateCaseMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getRamp(
  theme: ResolvedVideoTheme,
  kind: PrivateCaseMotionKind,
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

function _createPoseForFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  revealDuration: number,
  frame: number,
): PrivateCaseFramePose {
  const { whip } = theme.semantic.motion;
  const travel = _getRamp(theme, "travel", frame, 44, 40);
  const standUp = _getRamp(theme, "entrance", frame, 36, whip);
  const sitDown = _getRamp(theme, "entrance", frame, 84, whip);
  const closure = _getRamp(theme, "entrance", frame, 86, 22);
  const waitingReveal = _getRamp(theme, "reveal", frame, 84, revealDuration);
  return {
    frame,
    travel,
    supporterX: 330 + 450 * travel,
    supporterY: 410 - 12 * standUp + 12 * sitDown,
    isWalking: frame >= 36 && frame < 92,
    closure,
    waitingOpacity: input.showWaitingSupporter ? 1 : 1 - waitingReveal,
  };
}

/** Returns scaled stroke half-widths and room corner radius from the theme. */
export function getPrivateCaseThemeMetrics(
  theme: ResolvedVideoTheme,
): PrivateCaseThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    roomHalf: 0.5,
    roomRadius: scales.corner(20),
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    jambHalf: scales.stroke(6) / 2,
    doorHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    personHalf: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for conversation diagnostics. */
export function createPrivateCaseNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PRIVATE_CASE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getPrivateCaseSlotDiagnostic(
  options: Readonly<PrivateCaseDiagnosticOptions>,
): PrivateCaseSlotDiagnostic | undefined {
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
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples supporter motion, partition closure, and waiting inset opacity. */
export function getPrivateCaseTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PrivateCaseFramePose[] {
  const { panel, reveal } = theme.semantic.motion;
  const revealDuration = reveal.duration ?? panel;
  return LOOP_FRAMES.map((frame) => {
    return _createPoseForFrame(input, theme, revealDuration, frame);
  });
}
