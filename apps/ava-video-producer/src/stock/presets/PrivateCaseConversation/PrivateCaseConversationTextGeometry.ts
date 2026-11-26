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

type Point2D = Readonly<{ x: number; y: number }>;

type PrivateCaseDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type PrivateCaseSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const MITER_LIMIT = 4;

function _unitVector(from: Point2D, to: Point2D): Point2D | null {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 0 ? { x: deltaX / length, y: deltaY / length } : null;
}

function _getCornerPoints(
  previous: Point2D,
  current: Point2D,
  next: Point2D,
  halfWidth: number,
): Point2D[] {
  const unitIn = _unitVector(current, previous);
  const unitOut = _unitVector(current, next);
  if (!unitIn || !unitOut) {
    return [current];
  }
  const bevel: Point2D[] = [
    {
      x: current.x - unitIn.y * halfWidth,
      y: current.y + unitIn.x * halfWidth,
    },
    {
      x: current.x + unitIn.y * halfWidth,
      y: current.y - unitIn.x * halfWidth,
    },
    {
      x: current.x - unitOut.y * halfWidth,
      y: current.y + unitOut.x * halfWidth,
    },
    {
      x: current.x + unitOut.y * halfWidth,
      y: current.y - unitOut.x * halfWidth,
    },
  ];
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (sinHalfAngle <= 0 || 1 / sinHalfAngle > MITER_LIMIT) {
    return bevel;
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  if (bisectorLength <= 0) {
    return bevel;
  }
  const miterDistance = halfWidth / sinHalfAngle;
  return [
    ...bevel,
    {
      x: current.x + (bisectorX / bisectorLength) * miterDistance,
      y: current.y + (bisectorY / bisectorLength) * miterDistance,
    },
  ];
}

/**
 * Computes the exact SVG stroked bounding box of the closing door polygon
 * under `strokeMiterlimit="4"`.
 */
export function getClosingDoorBox(
  closure: number,
  doorHalf: number,
): StockObstacleBox {
  const tipX = 623 + 90 * (1 - closure);
  const tipY = 310 + 140 * closure;
  const vertices: readonly Point2D[] = [
    { x: 623, y: 310 },
    { x: tipX, y: tipY },
    { x: tipX + 8, y: tipY },
    { x: 631, y: 310 },
  ];
  const points = vertices.flatMap((current, index) => {
    const previous = vertices[(index + vertices.length - 1) % vertices.length];
    const next = vertices[(index + 1) % vertices.length];
    return _getCornerPoints(previous, current, next, doorHalf);
  });
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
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
    kinds: ["travel", "entrance", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples supporter motion, partition closure, and waiting inset opacity. */
export function getPrivateCaseTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PrivateCaseFramePose[] {
  const { whip, panel, reveal } = theme.semantic.motion;
  const revealDuration = reveal.duration ?? panel;
  return LOOP_FRAMES.map((frame) => {
    const travel = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 44,
      authoredFrames: 40,
    });
    const standUp = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 36,
      authoredFrames: whip,
    });
    const sitDown = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 84,
      authoredFrames: whip,
    });
    const closure = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 86,
      authoredFrames: 22,
    });
    const waitingReveal = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 84,
      authoredFrames: revealDuration,
    });
    return {
      frame,
      travel,
      supporterX: 330 + 450 * travel,
      supporterY: 410 - 12 * standUp + 12 * sitDown,
      isWalking: frame >= 36 && frame < 92,
      closure,
      waitingOpacity: input.showWaitingSupporter ? 1 : 1 - waitingReveal,
    };
  });
}
