import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_REGROUPING_ITEM,
  createBoundaryNeighbor,
  getBoundarySlotDiagnostic,
  getBoundaryThemeMetrics,
  getBoundaryTimelineFromTheme,
} from "../BoundaryRegroupingEffectTextGeometry";
import {
  getBoundaryCellSlots,
  type BoundaryBuildContext,
} from "./getBoundaryCellSlots";
import { getBoundaryClearanceRelations } from "./getBoundaryClearanceRelations";
import { getBoundaryGroupingSlots } from "./getBoundaryGroupingSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BoundaryRegroupingEffect.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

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

function _getGridObstacles(
  context: Readonly<BoundaryBuildContext>,
): StockObstacleBox[] {
  const inset = context.metrics.borderInset;
  return context.input.cells.map((cell) => {
    const x = 60 + cell.column * 120;
    const y = 150 + cell.row * 110;
    return {
      xMin: x - inset,
      xMax: x + 120 + inset,
      yMin: y - inset,
      yMax: y + 110 + inset,
    };
  });
}

function _clearOfGrid(
  context: Readonly<BoundaryBuildContext>,
  baseSlot: WrappedTextSlot,
  gridObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles: gridObstacles,
    }),
    ...getBoundarySlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createBoundaryNeighbor("cells.grid", "sketch.box"),
      shapeNeighbor: createBoundaryNeighbor("seams.outlines", "sketch.shape"),
    }),
  };
}

function _getTotalsSlots(
  context: Readonly<BoundaryBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const records = input.cells.reduce((sum, cell) => {
    return sum + cell.records;
  }, 0);
  const population = input.cells.reduce((sum, cell) => {
    return sum + cell.population;
  }, 0);
  const gridObstacles = _getGridObstacles(context);
  const totalLabel = _clearOfGrid(
    context,
    getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      ["copy", "total"],
      input.copy.total,
      60,
      520,
      270,
      14,
      4,
    ),
    gridObstacles,
  );
  const recordsTotal = _clearOfGrid(
    context,
    {
      ...getStockLabelSlot(
        theme,
        BOUNDARY_REGROUPING_ITEM,
        ["totals", "records"],
        String(records),
        360,
        510,
        260,
        18,
        1,
      ),
      fieldPath: ["cells"],
    },
    gridObstacles,
  );
  const baseTotals: WrappedTextSlot[] = [
    totalLabel,
    recordsTotal,
    getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      ["copy", "records"],
      input.copy.records,
      360,
      536,
      260,
      12,
      4,
    ),
    {
      ...getStockLabelSlot(
        theme,
        BOUNDARY_REGROUPING_ITEM,
        ["totals", "population"],
        String(population),
        650,
        510,
        250,
        18,
        1,
      ),
      fieldPath: ["cells"],
    },
    getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      ["copy", "population"],
      input.copy.population,
      650,
      536,
      250,
      12,
      4,
    ),
  ];
  if (input.measure !== "normalized") {
    return baseTotals;
  }
  return [
    ...baseTotals,
    getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      ["copy", "per"],
      input.copy.per,
      520,
      90,
      280,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      ["rateBase"],
      String(input.rateBase),
      830,
      90,
      70,
      16,
      1,
    ),
  ];
}

/**
 * Declares context, atomic cell, grouping ledger, and total text slots for
 * `boundary-regrouping-effect` with obstacle and pairwise clearance.
 */
export function getBoundaryRegroupingTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: BoundaryBuildContext = {
    input,
    theme,
    timeline: getBoundaryTimelineFromTheme(theme),
    metrics: getBoundaryThemeMetrics(theme),
  };
  const slots: TextSlot[] = [
    getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      ["copy", "context"],
      input.copy.context,
      60,
      32,
      840,
      16,
      2,
    ),
    ...getBoundaryCellSlots(context),
    ...getBoundaryGroupingSlots(context),
    ..._getTotalsSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getBoundaryClearanceRelations(input),
  ).map(_clampClearedSlot);
}
