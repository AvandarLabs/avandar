import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for PDF Nearest Label Review slots and neighbors. */
export const PDF_REVIEW_ITEM = "pdf-nearest-label-review";
/** Half of the default 1 px stroke on review page, rail, and row boxes. */
export const REVIEW_BOX_HALF_STROKE = 0.5;
/** Settled left x-coordinate of the sliding extraction row card. */
export const EXTRACTION_SETTLED_X = 540;
/** Start left x-coordinate of the sliding extraction row card. */
export const EXTRACTION_START_X = 588;
/** Width of candidate rail cards and the extracted result row card. */
export const REVIEW_CARD_WIDTH = 360;
/** Height of each candidate label rail card. */
export const RAIL_CARD_HEIGHT = 92;
/** Top y-coordinate of the extracted result row card. */
export const EXTRACTION_TOP_Y = 440;
/** Height of the extracted result row card. */
export const EXTRACTION_HEIGHT = 105;
/** Vertical y-coordinate of the horizontal figure and extraction guide. */
export const SOURCE_GUIDE_Y = 153;
/** Horizontal x-coordinate of the vertical extraction source guide. */
export const EXTRACTION_GUIDE_X = 520;

type ReviewSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ReviewDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Creates a canonical non-text neighbor identity for review diagnostics. */
export function createReviewNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PDF_REVIEW_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns half of the theme-scaled default stroke width on choice marks. */
export function getReviewChoiceHalfStroke(theme: ResolvedVideoTheme): number {
  return (theme.semantic.stroke.default * theme.semantic.stroke.scale) / 2;
}

/**
 * Returns rough-box, rough-shape, and travel-easing diagnostics for one
 * `PdfNearestLabelReview` slot producer.
 */
export function getReviewSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<ReviewDiagnosticOptions>): ReviewSlotDiagnostic | undefined {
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

function _translateBounds(
  bounds: StockTextRectangle | undefined,
  deltaX: number,
): StockTextRectangle | undefined {
  if (!bounds) {
    return undefined;
  }
  return {
    ...bounds,
    x: bounds.x + deltaX,
  };
}

/** Translates a checked wrapped extraction slot to the active frame x. */
export function translateWrappedReviewSlot(
  slot: CheckedWrappedTextSlotContext,
  targetX: number,
): CheckedWrappedTextSlotContext {
  const deltaX = targetX - slot.x;
  return {
    ...slot,
    x: targetX,
    availableBounds: _translateBounds(slot.availableBounds, deltaX),
  };
}

/** Translates a checked literal extraction slot to the active frame x. */
export function translateRawReviewSlot(
  slot: SingleLineTextSlot,
  targetX: number,
): SingleLineTextSlot {
  const deltaX = targetX - slot.x;
  return {
    ...slot,
    x: targetX,
    availableBounds: _translateBounds(slot.availableBounds, deltaX),
  };
}
