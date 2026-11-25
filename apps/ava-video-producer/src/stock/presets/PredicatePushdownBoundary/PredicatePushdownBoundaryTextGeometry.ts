import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PredicatePushdownBoundary.schema";

/** Stock preset identity for Predicate Pushdown Boundary slots. */
export const PUSHDOWN_ITEM = "predicate-pushdown-boundary";
/** Vertical boundary x-coordinate separating source and local query sides. */
export const BOUNDARY_X = 500;
/** Settled x-coordinate of the predicate badge's inner text column. */
export const PREDICATE_SETTLED_X = 64;
/** Start x-coordinate of the predicate badge's inner text column. */
export const PREDICATE_START_X = 300;
/** Top y-coordinate of the predicate badge rectangle. */
export const PREDICATE_TOP_Y = 92;
/** Width of the predicate badge rectangle. */
export const PREDICATE_WIDTH = 364;
/** Height of the predicate badge rectangle. */
export const PREDICATE_HEIGHT = 82;
/** X-coordinate of source row text column. */
export const SOURCE_ROW_X = 64;
/** Settled x-coordinate of transferred row text column. */
export const TRANSFER_ROW_X = 580;
/** Width of every source and transferred row card. */
export const ROW_CARD_WIDTH = 332;
/** Height of every source and transferred row card. */
export const ROW_CARD_HEIGHT = 32;
/** First row center y-coordinate. */
export const ROW_FIRST_Y = 246;

/** Scaled stroke and corner dimensions read from the resolved theme. */
export type PushdownThemeMetrics = Readonly<{
  boundaryHalf: number;
  predicateRadius: number;
  predicateHalf: number;
  rowRadius: number;
  rowHalf: number;
  gateHalf: number;
}>;

type PushdownDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type PushdownDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

/** Returns scaled stroke halves and corner radii for pushdown geometry. */
export function getPushdownThemeMetrics(
  theme: ResolvedVideoTheme,
): PushdownThemeMetrics {
  const tokens = theme.components.PredicatePushdownBoundary;
  const strokeScale = theme.semantic.stroke.scale;
  const cornerScale = theme.semantic.corner.scale;
  return {
    boundaryHalf: (tokens.boundaryWidth * strokeScale) / 2,
    predicateRadius: tokens.predicateRadius * cornerScale,
    predicateHalf: (tokens.predicateStrokeWidth * strokeScale) / 2,
    rowRadius: tokens.rowRadius * cornerScale,
    rowHalf: (tokens.rowStrokeWidth * strokeScale) / 2,
    gateHalf: (tokens.gateWidth * strokeScale) / 2,
  };
}

/** Returns matching rows in authored order under the inclusive predicate. */
export function getMatchingPushdownRows(input: Readonly<Input>): Input["rows"] {
  return input.rows.filter((row) => {
    return input.predicate.operator === ">="
      ? row.value >= input.predicate.threshold
      : row.value <= input.predicate.threshold;
  });
}

/** Creates a canonical non-text neighbor identity for pushdown diagnostics. */
export function createPushdownNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PUSHDOWN_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and easing diagnostics for one
 * `PredicatePushdownBoundary` slot producer.
 */
export function getPushdownSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  motionKinds = ["travel"],
}: Readonly<PushdownDiagnosticOptions>): PushdownDiagnostic | undefined {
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

function _translateBounds(
  bounds: StockTextRectangle | undefined,
  deltaX: number,
  deltaY: number,
): StockTextRectangle | undefined {
  if (!bounds) {
    return undefined;
  }
  return {
    ...bounds,
    x: bounds.x + deltaX,
    y: bounds.y + deltaY,
  };
}

/** Translates a checked wrapped pushdown slot to the active frame pose. */
export function translateWrappedPushdownSlot(
  slot: CheckedWrappedTextSlotContext,
  targetX: number,
  targetY: number,
): CheckedWrappedTextSlotContext {
  return {
    ...slot,
    x: targetX,
    y: targetY,
    availableBounds: _translateBounds(
      slot.availableBounds,
      targetX - slot.x,
      targetY - slot.y,
    ),
  };
}

/** Translates a checked literal pushdown slot to the active frame pose. */
export function translateRawPushdownSlot(
  slot: SingleLineTextSlot,
  targetX: number,
  targetY: number,
): SingleLineTextSlot {
  return {
    ...slot,
    x: targetX,
    y: targetY,
    availableBounds: _translateBounds(
      slot.availableBounds,
      targetX - slot.x,
      targetY - slot.y,
    ),
  };
}
