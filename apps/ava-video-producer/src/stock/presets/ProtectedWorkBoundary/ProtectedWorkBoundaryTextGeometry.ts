import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ProtectedWorkBoundary.schema";

/** Stock preset identity for Protected Work Boundary text slots. */
export const BOUNDARY_ITEM = "protected-work-boundary";
/** Half of the literal 1 px stroke on block rects, tray, and links. */
export const BOUNDARY_UNIT_HALF_STROKE = 0.5;
/** Radius of the worker hand marker attached to the request card left edge. */
export const BOUNDARY_HAND_RADIUS = 5;
/** Top y-coordinate of all equal schedule block rectangles. */
export const BOUNDARY_SLOT_TOP = 210;
/** Bottom y-coordinate of all equal schedule block rectangles. */
export const BOUNDARY_SLOT_BOTTOM = 510;
/** Fixed height of the travelling request card. */
export const BOUNDARY_CARD_HEIGHT = 90;

/** Axis-aligned 2D rectangle used for line-band and moving-shape checks. */
export type BoundaryBox = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Scaled stroke half-widths and corner radii derived from theme tokens. */
export type BoundaryThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  cardRadius: number;
  trayRadius: number;
};

/** Request card placement and visibility flags at one loop frame. */
export type BoundaryFramePose = {
  frame: number;
  slotsVisible: boolean;
  requestVisible: boolean;
  dispositionVisible: boolean;
  requestX: number;
  requestY: number;
  requestWidth: number;
};

type BoundaryEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type BoundaryDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type BoundarySlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type RequestEndpoints = {
  requestedX: number;
  destinationX: number;
  destinationY: number;
  requestWidth: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths and rounded-rect radii from the theme. */
export function getBoundaryThemeMetrics(
  theme: ResolvedVideoTheme,
): BoundaryThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    cardRadius: scales.corner(6),
    trayRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Returns whether two open 1D coordinate intervals overlap. */
export function doBoundaryIntervalsOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

/** Creates a non-text neighbor identity for protected-work-boundary issues. */
export function createBoundaryNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: BOUNDARY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Clamps a rectangle from four explicit edges with a 0.01 px minimum span. */
export function createBoundaryBounds(
  edges: Readonly<BoundaryEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getBoundarySlotDiagnostic(
  options: Readonly<BoundaryDiagnosticOptions>,
): BoundarySlotDiagnostic | undefined {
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

function _getSlotCardX(slotCount: number, slotIndex: number): number {
  return 50 + (slotIndex * 860) / slotCount + 2;
}

function _getRequestEndpoints(input: Readonly<Input>): RequestEndpoints {
  const slotCount = input.slots.length;
  const requestedIndex = input.slots.findIndex((slot) => {
    return slot.id === input.request.requestedSlotId;
  });
  const agreedIndex = input.slots.findIndex((slot) => {
    return slot.id === input.request.agreedSlotId;
  });
  return {
    requestedX: _getSlotCardX(slotCount, requestedIndex),
    destinationX:
      input.request.placement === "defer"
        ? 660
        : _getSlotCardX(slotCount, agreedIndex),
    destinationY: input.request.placement === "defer" ? 85 : 400,
    requestWidth: Math.min(860 / slotCount - 4, 240),
  };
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

function _getFramePose(
  theme: ResolvedVideoTheme,
  endpoints: Readonly<RequestEndpoints>,
  frame: number,
): BoundaryFramePose {
  const approach = _getTravelRamp(theme, frame, 39, 21);
  const lift = _getTravelRamp(theme, frame, 60, 16);
  const travel = _getTravelRamp(theme, frame, 77, 28);
  const land = _getTravelRamp(theme, frame, 105, 25);
  const approachedX = 270 + (endpoints.requestedX - 270) * approach;
  const liftedY = 90 + (60 - 90) * lift;
  return {
    frame,
    slotsVisible: _getRevealRamp(theme, frame, 12, 26) > 0,
    requestVisible: _getRevealRamp(theme, frame, 39, 7) > 0,
    dispositionVisible: _getRevealRamp(theme, frame, 77, 20) > 0,
    requestX: approachedX + (endpoints.destinationX - approachedX) * travel,
    requestY: liftedY + (endpoints.destinationY - liftedY) * land,
    requestWidth: endpoints.requestWidth,
  };
}

/** Evaluates request position and layer visibility across all 180 frames. */
export function getBoundaryTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BoundaryFramePose[] {
  const endpoints = _getRequestEndpoints(input);
  return LOOP_FRAMES.map((frame) => {
    return _getFramePose(theme, endpoints, frame);
  });
}
