import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { getSocketPointFromIndex } from "./getSocketPointFromIndex";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ExpiringLease.schema";

/** Stock preset identity for Expiring Lease slots. */
export const EXPIRING_LEASE_ITEM = "expiring-lease";

const DOCK_CENTER_X = 480;
const DOCK_CENTER_Y = 430;
const DOCK_RADIUS = 34;
const SOCKET_RADIUS = 32;
const COLLAR_RADIUS = 46;
const COLLAR_STROKE = 5;

/** Scaled stroke halves for Expiring Lease rings, routes, and collars. */
export type LeaseThemeMetrics = {
  emphasisHalf: number;
  defaultHalf: number;
  collarHalf: number;
};

/** Circular obstacle with stroke-expanded outer radius in viewBox coords. */
export type LeaseCircleObstacle = {
  centerX: number;
  centerY: number;
  radius: number;
};

type LeaseSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type LeaseDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type LineBand = { xMin: number; xMax: number; yMin: number; yMax: number };

function _clampSideForCircle(
  bounds: StockTextRectangle,
  band: LineBand,
  circle: LeaseCircleObstacle,
): StockTextRectangle {
  const topEdge = circle.centerY - circle.radius;
  const bottomEdge = circle.centerY + circle.radius;
  if (band.yMax <= topEdge || band.yMin >= bottomEdge) {
    return bounds;
  }
  const distanceY =
    band.yMax < circle.centerY
      ? circle.centerY - band.yMax
      : band.yMin > circle.centerY
        ? band.yMin - circle.centerY
        : 0;
  const chordHalf = Math.sqrt(
    Math.max(0, circle.radius * circle.radius - distanceY * distanceY),
  );
  const clampedRight =
    band.xMin < circle.centerX
      ? Math.min(bounds.x + bounds.width, circle.centerX - chordHalf)
      : bounds.x + bounds.width;
  return { ...bounds, width: Math.max(0.01, clampedRight - bounds.x) };
}

function _clampVerticalForCircle(
  bounds: StockTextRectangle,
  band: LineBand,
  circle: LeaseCircleObstacle,
  slotY: number,
): StockTextRectangle {
  const leftEdge = circle.centerX - circle.radius;
  const rightEdge = circle.centerX + circle.radius;
  if (band.xMax <= leftEdge || band.xMin >= rightEdge) {
    return bounds;
  }
  if (slotY < circle.centerY) {
    const clampedBottom = Math.min(
      bounds.y + bounds.height,
      circle.centerY - circle.radius,
    );
    return { ...bounds, height: Math.max(0.01, clampedBottom - bounds.y) };
  }
  const clampedTop = Math.max(bounds.y, circle.centerY + circle.radius);
  return {
    ...bounds,
    y: clampedTop,
    height: Math.max(0.01, bounds.y + bounds.height - clampedTop),
  };
}

function _getVerticalBands(slot: TextSlot): LineBand[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns scaled ring, route, and collar half-strokes from the theme. */
export function getLeaseThemeMetrics(
  theme: ResolvedVideoTheme,
): LeaseThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    collarHalf: scales.stroke(COLLAR_STROKE) / 2,
  };
}

/** Creates a non-text neighbor identity for Expiring Lease diagnostics. */
export function createLeaseNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: EXPIRING_LEASE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or travel-easing diagnostics for one lease slot. */
export function getLeaseSlotDiagnostic({
  theme,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<LeaseDiagnosticOptions>): LeaseSlotDiagnostic | undefined {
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
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Builds the native `text.graphic.value` role without unused style props. */
export function getLeaseNativeValueRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const valueRole = theme.semantic.text.graphic.value;
  return {
    ...valueRole,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Returns all socket rings, the optional holder collar, and the pool dock. */
export function getLeaseCircleObstacles(
  input: Readonly<Input>,
  metrics: LeaseThemeMetrics,
): LeaseCircleObstacle[] {
  const holderIndex = input.participants.findIndex(
    propEq("id", input.holderId),
  );
  const sockets = input.participants.map((_participant, index) => {
    const point = getSocketPointFromIndex({
      index,
      numParticipants: input.participants.length,
    });
    return {
      centerX: point.x,
      centerY: point.y,
      radius: SOCKET_RADIUS + metrics.emphasisHalf,
    };
  });
  const holderPoint = getSocketPointFromIndex({
    index: holderIndex,
    numParticipants: input.participants.length,
  });
  const collar = input.showLifetime
    ? [
        {
          centerX: holderPoint.x,
          centerY: holderPoint.y,
          radius: COLLAR_RADIUS + metrics.collarHalf,
        },
      ]
    : [];
  return [
    ...sockets,
    ...collar,
    {
      centerX: DOCK_CENTER_X,
      centerY: DOCK_CENTER_Y,
      radius: DOCK_RADIUS + metrics.emphasisHalf,
    },
  ];
}

/** Clamps a slot rectangle against every circular lease obstacle in 2D. */
export function getLeaseCircleClearedBounds(
  slot: TextSlot,
  baseBounds: StockTextRectangle,
  circles: readonly LeaseCircleObstacle[],
  sideOnly = false,
): StockTextRectangle {
  return _getVerticalBands(slot).reduce<StockTextRectangle>(
    (currentBounds, band) => {
      return circles.reduce<StockTextRectangle>((updatedBounds, circle) => {
        return sideOnly
          ? _clampSideForCircle(updatedBounds, band, circle)
          : _clampVerticalForCircle(updatedBounds, band, circle, slot.y);
      }, currentBounds);
    },
    baseBounds,
  );
}
