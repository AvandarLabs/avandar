import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";

/** Stock preset identity for Retail Shelf Replenishment text slots. */
export const RETAIL_SHELF_ITEM = "retail-shelf-replenishment";

/** Half-width of unscaled 1 px SVG strokes in Retail Shelf Replenishment. */
export const SHELF_UNIT_HALF_STROKE = 0.5;

/** A 2D point in Retail Shelf Replenishment viewBox coordinates. */
export type ShelfPoint = Readonly<{ x: number; y: number }>;

/** Motion easing kinds animating retail shelf geometry. */
export type ShelfMotionKind = "travel";

type ShelfBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: "box" | "shape" | "static";
  motions: readonly ShelfMotionKind[];
}>;

type ShelfPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly ShelfPoint[];
  kind: "box" | "shape" | "static";
  motions: readonly ShelfMotionKind[];
}>;

type ShelfCircleObstacle = Readonly<{
  shape: "circle";
  cx: number;
  cy: number;
  radius: number;
  kind: "box" | "shape" | "static";
  motions: readonly ShelfMotionKind[];
}>;

/** Obstacles with exact geometry, sketch kind, and motion tags. */
export type ShelfObstacle =
  | ShelfBoxObstacle
  | ShelfPolygonObstacle
  | ShelfCircleObstacle;

/** Scaled stroke half-widths for shelf structure, basket, and actors. */
export type ShelfThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  personHalf: number;
};

/** Physical pose and owner of one conserved product unit at one frame. */
export type ShelfUnitPose = {
  goodIndex: number;
  x: number;
  y: number;
  isMoving: boolean;
  owner: "trolley" | "retailer-hand" | "shelf" | "shopper-hand" | "basket";
};

/** Actor body and hand coordinates at one frame. */
export type ShelfActorPose = {
  x: number;
  y: number;
  handX: number;
  handY: number;
  isMoving: boolean;
};

/** Complete carrier, order slip, unit, actor, and count state at one frame. */
export type ShelfFramePose = {
  frame: number;
  carrierX: number;
  carrierMoved: boolean;
  orderSlipX: number;
  orderSlipY: number;
  slipMoved: boolean;
  units: ShelfUnitPose[];
  shelfQuantities: number[];
  retailer: ShelfActorPose;
  shopper: ShelfActorPose;
};

/** Geometry diagnostic fields attached to a retail shelf text slot. */
export type ShelfSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ShelfDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly ShelfMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled stroke half-widths for retail shelf geometry. */
export function getShelfThemeMetrics(
  theme: ResolvedVideoTheme,
): ShelfThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personHalf: (scales.stroke(2.5) * 40) / 96,
  };
}

/** Creates a non-text neighbor identity for retail shelf diagnostics. */
export function createShelfNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: RETAIL_SHELF_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getShelfSlotDiagnostic(
  options: Readonly<ShelfDiagnosticOptions>,
): ShelfSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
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
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}
