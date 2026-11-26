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
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./CatchmentUnionGaps.schema";

/** Stock preset identity for Catchment Union Gaps text slots. */
export const CATCHMENT_UNION_ITEM = "catchment-union-gaps";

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

type CatchmentSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type Point2D = readonly [number, number];

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const FOOTPRINT_WIDTH = 1.4;
const MITER_LIMIT = 4;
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

/** Reports whether a household lies strictly inside any catchment polygon. */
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

function _getVertexMiterBox(
  prev: Point2D,
  curr: Point2D,
  next: Point2D,
  halfStroke: number,
): StockObstacleBox {
  const inDx = prev[0] - curr[0];
  const inDy = prev[1] - curr[1];
  const inLen = Math.hypot(inDx, inDy);
  const outDx = next[0] - curr[0];
  const outDy = next[1] - curr[1];
  const outLen = Math.hypot(outDx, outDy);
  if (inLen === 0 || outLen === 0) {
    return {
      xMin: curr[0] - halfStroke,
      xMax: curr[0] + halfStroke,
      yMin: curr[1] - halfStroke,
      yMax: curr[1] + halfStroke,
    };
  }
  const unitInX = inDx / inLen;
  const unitInY = inDy / inLen;
  const unitOutX = outDx / outLen;
  const unitOutY = outDy / outLen;
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLen = Math.hypot(bisectorX, bisectorY);
  const useMiter =
    sinHalfAngle > 0 && 1 / sinHalfAngle <= MITER_LIMIT && bisectorLen > 1e-9;
  const miterX = useMiter
    ? curr[0] + (bisectorX / bisectorLen) * (halfStroke / sinHalfAngle)
    : curr[0];
  const miterY = useMiter
    ? curr[1] + (bisectorY / bisectorLen) * (halfStroke / sinHalfAngle)
    : curr[1];
  return {
    xMin: Math.min(curr[0] - halfStroke, miterX),
    xMax: Math.max(curr[0] + halfStroke, miterX),
    yMin: Math.min(curr[1] - halfStroke, miterY),
    yMax: Math.max(curr[1] + halfStroke, miterY),
  };
}

/** Computes exact SVG miter-expanded stroke bounds for a projected polygon. */
export function getCatchmentPolygonStrokeBounds(
  polygon: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox {
  const projected: Point2D[] = polygon.map(([x, y]) => {
    return [70 + x * 4.8, 160 + y * 2.8];
  });
  const boxes = projected.map((curr, index) => {
    const prev = projected[(index - 1 + projected.length) % projected.length];
    const next = projected[(index + 1) % projected.length];
    return _getVertexMiterBox(prev, curr, next, halfStroke);
  });
  return {
    xMin: Math.min(
      ...boxes.map((box) => {
        return box.xMin;
      }),
    ),
    xMax: Math.max(
      ...boxes.map((box) => {
        return box.xMax;
      }),
    ),
    yMin: Math.min(
      ...boxes.map((box) => {
        return box.yMin;
      }),
    ),
    yMax: Math.max(
      ...boxes.map((box) => {
        return box.yMax;
      }),
    ),
  };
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
