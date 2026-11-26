import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CATCHMENT_CANVAS_EDGES,
  CATCHMENT_UNION_ITEM,
  createCatchmentNeighbor,
  getCatchmentSlotDiagnostic,
  getCatchmentThemeMetrics,
  type CatchmentThemeMetrics,
} from "../CatchmentUnionGapsTextGeometry";
import { getCatchmentClearanceRelations } from "./getCatchmentClearanceRelations";
import {
  getCatchmentHouseholdSlots,
  getCatchmentRosterObstacles,
  type CatchmentRosterObstacles,
} from "./getCatchmentHouseholdSlots";
import { getCatchmentPolygonStrokeBoxes } from "./getCatchmentPolygonStrokeBoxes";
import { getCatchmentSummaryCounterSlots } from "./getCatchmentSummaryCounterSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CatchmentUnionGaps.schema";

const MAP_PANEL_OBSTACLE: StockObstacleBox = {
  xMin: 60,
  xMax: 560,
  yMin: 150,
  yMax: 450,
};

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _boundsMatch(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): boolean {
  return (
    Math.abs(first.x - second.x) < 1e-6 &&
    Math.abs(first.y - second.y) < 1e-6 &&
    Math.abs(first.width - second.width) < 1e-6 &&
    Math.abs(first.height - second.height) < 1e-6
  );
}

function _createLabel(
  theme: ResolvedVideoTheme,
  path: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, 12 | 18 | 24, number],
): WrappedTextSlot {
  const [x, y, width, fontSize, maxLines] = geometry;
  return getStockLabelSlot(
    theme,
    CATCHMENT_UNION_ITEM,
    path,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
  );
}

function _clearWithGapAttribution(
  theme: ResolvedVideoTheme,
  baseSlot: WrappedTextSlot,
  shapeObstacles: readonly StockObstacleBox[],
  gapBoxes: readonly StockObstacleBox[],
  shapeNeighborId: string,
): WrappedTextSlot {
  const bands = getStockSlotLineBounds(baseSlot);
  const withoutGap = getBoundsClearedOfObstacles({
    bands,
    initial: CATCHMENT_CANVAS_EDGES,
    obstacles: shapeObstacles,
  });
  const withGap = getBoundsClearedOfObstacles({
    bands,
    initial: CATCHMENT_CANVAS_EDGES,
    obstacles: [...shapeObstacles, ...gapBoxes],
  });
  const gapTightens = !_boundsMatch(withoutGap, withGap);
  return {
    ...baseSlot,
    availableBounds: withGap,
    ...getCatchmentSlotDiagnostic({
      theme,
      boxNeighbor: gapTightens
        ? createCatchmentNeighbor("households.gapOutline", "sketch.box")
        : undefined,
      shapeNeighbor: createCatchmentNeighbor(shapeNeighborId, "sketch.shape"),
      motionNeighbor: gapTightens
        ? createCatchmentNeighbor(
            "households.gapReveal",
            "motion.travel.easing",
          )
        : undefined,
    }),
  };
}

function _getSwatchBox(index: number, swatchHalf: number): StockObstacleBox {
  return {
    xMin: 40 + index * 230,
    xMax: 68 + index * 230,
    yMin: 78 - swatchHalf,
    yMax: 78 + swatchHalf,
  };
}

function _getCatchmentNameSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<CatchmentThemeMetrics>,
  shapeObstacles: readonly StockObstacleBox[],
  gapBoxes: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return input.catchments.map((catchment, index) => {
    const baseSlot = _createLabel(
      theme,
      ["catchments", index, "label"],
      catchment.label,
      [40 + index * 230, 97, 210, 12, 3],
    );
    return _clearWithGapAttribution(
      theme,
      baseSlot,
      [_getSwatchBox(index, metrics.swatchHalf), ...shapeObstacles],
      gapBoxes,
      "catchments.swatches",
    );
  });
}

function _getSummaryCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  shapeObstacles: readonly StockObstacleBox[],
  gapBoxes: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const captions = (
    [
      ["covered", 40],
      ["uncovered", 350],
      ["total", 660],
    ] as const
  ).map(([key, x]) => {
    return _createLabel(theme, ["copy", key], input.copy[key], [
      x,
      482,
      290,
      12,
      3,
    ]);
  });
  if (input.copy[input.measure].trim().length > 0) {
    return captions;
  }
  return captions.map((slot) => {
    return _clearWithGapAttribution(
      theme,
      slot,
      shapeObstacles,
      gapBoxes,
      "catchments.outlines",
    );
  });
}

function _getBannerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<CatchmentThemeMetrics>,
  shapeObstacles: readonly StockObstacleBox[],
  roster: Readonly<CatchmentRosterObstacles>,
): readonly [WrappedTextSlot, WrappedTextSlot, WrappedTextSlot] {
  const swatches = input.catchments.map((_c, index) => {
    return _getSwatchBox(index, metrics.swatchHalf);
  });
  const context = _createLabel(
    theme,
    ["copy", "context"],
    input.copy.context,
    [40, 36, 880, 18, 2],
  );
  const measure = _createLabel(
    theme,
    ["copy", input.measure],
    input.copy[input.measure],
    [40, 461, 880, 12, 2],
  );
  return [
    _clearWithGapAttribution(
      theme,
      context,
      swatches,
      [],
      "catchments.swatches",
    ),
    _clearWithGapAttribution(
      theme,
      measure,
      shapeObstacles,
      roster.gapBoxes,
      "catchments.outlines",
    ),
    _createLabel(
      theme,
      ["copy", "overlap"],
      input.copy.overlap,
      [40, 580, 880, 12, 1],
    ),
  ];
}

/**
 * Declares catchment legend labels, household roster numbers and labels, and
 * summary counters for `catchment-union-gaps`.
 */
export function getCatchmentUnionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getCatchmentThemeMetrics(theme);
  const roster = getCatchmentRosterObstacles(input);
  const shapeObstacles = [
    MAP_PANEL_OBSTACLE,
    ...input.catchments.flatMap(({ polygon }) => {
      return getCatchmentPolygonStrokeBoxes(polygon, metrics.footprintHalf);
    }),
    ...roster.glyphBoxes,
  ];
  const [contextSlot, measureSlot, overlapSlot] = _getBannerSlots(
    input,
    theme,
    metrics,
    shapeObstacles,
    roster,
  );
  const slots: TextSlot[] = [
    ..._getCatchmentNameSlots(
      input,
      theme,
      metrics,
      shapeObstacles,
      roster.gapBoxes,
    ),
    ...getCatchmentHouseholdSlots(input, theme, roster),
    contextSlot,
    ..._getSummaryCaptionSlots(input, theme, shapeObstacles, roster.gapBoxes),
    ...getCatchmentSummaryCounterSlots(input, theme, MAP_PANEL_OBSTACLE),
    measureSlot,
    overlapSlot,
  ];
  return withStockTextClearance(
    slots,
    getCatchmentClearanceRelations(input),
  ).map(_clampClearedSlot);
}
