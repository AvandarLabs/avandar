import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { PlanarPolygon } from "../../geography/PlanarPolygon/PlanarPolygon";
import { getIntersectedStockBounds } from "../../primitives/getIntersectedStockBounds";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockBoundsEdges } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./CatchmentUnionGaps.schema";

/** Stock preset identity for Catchment Union Gaps text slots. */
export const CATCHMENT_UNION_ITEM = "catchment-union-gaps";

/** Canvas boundary edges shared by Catchment Union slot clearers. */
export const CATCHMENT_CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

/** Scaled swatch and footprint outline stroke half-widths from the theme. */
export type CatchmentThemeMetrics = {
  swatchHalf: number;
  footprintHalf: number;
};

/** Catchment union blend progress at one loop frame. */
export type CatchmentFramePose = {
  frame: number;
  progress: number;
};

type CatchmentDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Optional unsupported-geometry diagnostic fields for Catchment Union. */
export type CatchmentSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const FOOTPRINT_WIDTH = 1.4;
const HOUSE_STROKE_HALF = 0.5;
const HOUSE_ROOF_EDGE = Math.hypot(8, 7);

/** Returns scaled legend swatch and footprint outline half-widths. */
export function getCatchmentThemeMetrics(
  theme: ResolvedVideoTheme,
): CatchmentThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    swatchHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    footprintHalf: scales.stroke(FOOTPRINT_WIDTH) / 2,
  };
}

/** Creates a non-text neighbor identity for Catchment Union diagnostics. */
export function createCatchmentNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CATCHMENT_UNION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel-easing diagnostics. */
export function getCatchmentSlotDiagnostic(
  options: Readonly<CatchmentDiagnosticOptions>,
): CatchmentSlotDiagnostic | undefined {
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

/** Samples catchment union blend progress across all 180 loop frames. */
export function getCatchmentTimelineFromTheme(
  theme: ResolvedVideoTheme,
): CatchmentFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    return {
      frame,
      progress: getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 36,
        authoredFrames: 72,
      }),
    };
  });
}

/** Reports whether a household lies strictly inside a catchment polygon. */
export function isCatchmentHouseholdCovered(
  input: Readonly<Input>,
  household: Readonly<Input["households"][number]>,
): boolean {
  return input.catchments.some(({ polygon }) => {
    return (
      PlanarPolygon.getPointClassification({
        point: [household.x, household.y],
        polygon,
      }) === "inside"
    );
  });
}

/** Computes exact gable-roof interior bounds for a household glyph number. */
export function getCatchmentHouseInteriorBounds(
  slot: TextSlot,
  railY: number,
): StockTextRectangle {
  const paint = getStockTextPaint(slot);
  const eavesY = railY - 1;
  const roofHeight = paint ? Math.max(0, eavesY - paint.yMin) : 0;
  const halfWidth =
    roofHeight > 0
      ? Math.min(
          7.5,
          8 * (1 - roofHeight / 7) - (HOUSE_STROKE_HALF * HOUSE_ROOF_EDGE) / 7,
        )
      : 7.5;
  const roofTopY = railY - 8 + (HOUSE_STROKE_HALF * HOUSE_ROOF_EDGE) / 8;
  const wallBottomY = railY + 9 - HOUSE_STROKE_HALF;
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: 638 - Math.max(0.005, halfWidth),
    y: roofTopY,
    width: Math.max(0.01, halfWidth * 2),
    height: Math.max(0.01, wallBottomY - roofTopY),
  });
}
