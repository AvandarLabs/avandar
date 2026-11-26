import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Retail Shelf Replenishment text slots. */
export const RETAIL_SHELF_ITEM = "retail-shelf-replenishment";

/** Half-width of unscaled 1 px SVG strokes in Retail Shelf Replenishment. */
export const SHELF_UNIT_HALF_STROKE = 0.5;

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
  owner: "trolley" | "retailer-hand" | "shelf" | "shopper-hand" | "basket";
};

/** Actor body and hand coordinates at one frame. */
export type ShelfActorPose = {
  x: number;
  y: number;
  handX: number;
  handY: number;
};

/** Complete carrier, order slip, unit, actor, and count state at one frame. */
export type ShelfFramePose = {
  frame: number;
  carrierX: number;
  orderSlipX: number;
  orderSlipY: number;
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
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}
