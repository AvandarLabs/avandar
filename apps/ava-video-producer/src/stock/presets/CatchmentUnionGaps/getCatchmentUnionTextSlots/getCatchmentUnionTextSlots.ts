import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CATCHMENT_UNION_ITEM,
  createCatchmentNeighbor,
  getCatchmentPolygonStrokeBounds,
  getCatchmentSlotDiagnostic,
  getCatchmentThemeMetrics,
  isCatchmentHouseholdCovered,
  type CatchmentThemeMetrics,
} from "../CatchmentUnionGapsTextGeometry";
import { getCatchmentClearanceRelations } from "./getCatchmentClearanceRelations";
import { getCatchmentHouseholdSlots } from "./getCatchmentHouseholdSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CatchmentUnionGaps.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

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

function _getMapObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CatchmentThemeMetrics>,
): StockObstacleBox[] {
  const polygonBoxes = input.catchments.map(({ polygon }) => {
    return getCatchmentPolygonStrokeBounds(
      polygon,
      Math.max(metrics.footprintHalf, 2),
    );
  });
  return [MAP_PANEL_OBSTACLE, ...polygonBoxes];
}

function _getCatchmentNameSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<CatchmentThemeMetrics>,
  mapObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return input.catchments.map((catchment, index) => {
    const baseSlot = getStockLabelSlot(
      theme,
      CATCHMENT_UNION_ITEM,
      ["catchments", index, "label"],
      catchment.label,
      40 + index * 230,
      97,
      210,
      12,
      3,
    );
    const swatchBox: StockObstacleBox = {
      xMin: 40 + index * 230,
      xMax: 68 + index * 230,
      yMin: 78 - metrics.swatchHalf,
      yMax: 78 + metrics.swatchHalf,
    };
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles: [swatchBox, ...mapObstacles],
      }),
      ...getCatchmentSlotDiagnostic({
        theme,
        shapeNeighbor: createCatchmentNeighbor(
          "catchments.swatches",
          "sketch.shape",
        ),
      }),
    };
  });
}

function _getSummarySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<CatchmentThemeMetrics>,
  mapObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const denominator = input.households.reduce((sum, home) => {
    return sum + (input.measure === "members" ? home.members : 1);
  }, 0);
  const covered = input.households
    .filter((home) => {
      return isCatchmentHouseholdCovered(input, home);
    })
    .reduce((sum, home) => {
      return sum + (input.measure === "members" ? home.members : 1);
    }, 0);
  const swatchBoxes = input.catchments.map((_catchment, index) => {
    return {
      xMin: 40 + index * 230,
      xMax: 68 + index * 230,
      yMin: 78 - metrics.swatchHalf,
      yMax: 78 + metrics.swatchHalf,
    };
  });
  const contextBase = getStockLabelSlot(
    theme,
    CATCHMENT_UNION_ITEM,
    ["copy", "context"],
    input.copy.context,
    40,
    36,
    880,
    18,
    2,
  );
  const measureBase = getStockLabelSlot(
    theme,
    CATCHMENT_UNION_ITEM,
    ["copy", input.measure],
    input.copy[input.measure],
    40,
    461,
    880,
    12,
    2,
  );
  return [
    {
      ...contextBase,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(contextBase),
        initial: CANVAS_EDGES,
        obstacles: swatchBoxes,
      }),
      ...getCatchmentSlotDiagnostic({
        theme,
        shapeNeighbor: createCatchmentNeighbor(
          "catchments.swatches",
          "sketch.shape",
        ),
      }),
    },
    getStockLabelSlot(
      theme,
      CATCHMENT_UNION_ITEM,
      ["copy", "covered"],
      input.copy.covered,
      40,
      482,
      290,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      CATCHMENT_UNION_ITEM,
      ["copy", "uncovered"],
      input.copy.uncovered,
      350,
      482,
      290,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      CATCHMENT_UNION_ITEM,
      ["copy", "total"],
      input.copy.total,
      660,
      482,
      290,
      12,
      3,
    ),
    {
      ...getStockLabelSlot(
        theme,
        CATCHMENT_UNION_ITEM,
        ["summary", "coveredCount"],
        String(covered),
        40,
        544,
        100,
        24,
        1,
      ),
      fieldPath: ["households"],
    },
    {
      ...getStockLabelSlot(
        theme,
        CATCHMENT_UNION_ITEM,
        ["summary", "uncoveredCount"],
        String(denominator - covered),
        350,
        544,
        100,
        24,
        1,
      ),
      fieldPath: ["households"],
    },
    {
      ...getStockLabelSlot(
        theme,
        CATCHMENT_UNION_ITEM,
        ["summary", "denominatorCount"],
        String(denominator),
        660,
        544,
        100,
        24,
        1,
      ),
      fieldPath: ["households"],
    },
    {
      ...measureBase,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(measureBase),
        initial: CANVAS_EDGES,
        obstacles: mapObstacles,
      }),
      ...getCatchmentSlotDiagnostic({
        theme,
        shapeNeighbor: createCatchmentNeighbor(
          "catchments.outlines",
          "sketch.shape",
        ),
      }),
    },
    getStockLabelSlot(
      theme,
      CATCHMENT_UNION_ITEM,
      ["copy", "overlap"],
      input.copy.overlap,
      40,
      580,
      880,
      12,
      1,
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
  const mapObstacles = _getMapObstacles(input, metrics);
  const slots: TextSlot[] = [
    ..._getCatchmentNameSlots(input, theme, metrics, mapObstacles),
    ...getCatchmentHouseholdSlots(input, theme),
    ..._getSummarySlots(input, theme, metrics, mapObstacles),
  ];
  return withStockTextClearance(
    slots,
    getCatchmentClearanceRelations(input),
  ).map(_clampClearedSlot);
}
