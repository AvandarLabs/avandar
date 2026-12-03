import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_CANVAS_EDGES,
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
import {
  getBoundaryGridAndSeamObstacles,
  getBoundaryGroupingSlots,
} from "./getBoundaryGroupingSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../BoundaryRegroupingEffect.schema";

const GRID_BELOW_SLOT_IDS: ReadonlySet<string> = new Set([
  "copy.total",
  "totals.records",
  "copy.records",
]);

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

function _createEdgesFromRect(
  rect: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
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

function _clearOneGridBelowSlot(
  context: Readonly<BoundaryBuildContext>,
  slot: TextSlot,
  gridObstacles: readonly StockObstacleBox[],
): TextSlot {
  if (
    slot.policy === "single-line" ||
    !GRID_BELOW_SLOT_IDS.has(slot.slotId) ||
    slot.text.trim().length === 0
  ) {
    return slot;
  }
  const current = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const cleared = getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(slot),
    initial: _createEdgesFromRect(current),
    obstacles: gridObstacles,
  });
  return {
    ...slot,
    availableBounds: cleared,
    ...(_boundsMatch(cleared, current)
      ? {}
      : getBoundarySlotDiagnostic({
          theme: context.theme,
          boxNeighbor: createBoundaryNeighbor("cells.grid", "sketch.box"),
          shapeNeighbor: createBoundaryNeighbor(
            "seams.outlines",
            "sketch.shape",
          ),
          motionNeighbor: createBoundaryNeighbor(
            "seams.lift",
            "motion.reveal.easing",
          ),
        })),
  };
}

function _createLabel(
  theme: ResolvedVideoTheme,
  path: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, 12 | 14 | 16 | 18, number],
): WrappedTextSlot {
  const [x, y, width, fontSize, maxLines] = geometry;
  return getStockLabelSlot(
    theme,
    BOUNDARY_REGROUPING_ITEM,
    path,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
  );
}

function _getTotalGridClearedSlots(
  context: Readonly<BoundaryBuildContext>,
  records: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return [
    _createLabel(
      theme,
      ["copy", "total"],
      input.copy.total,
      [60, 520, 270, 14, 4],
    ),
    {
      ..._createLabel(
        theme,
        ["totals", "records"],
        String(records),
        [360, 510, 260, 18, 1],
      ),
      fieldPath: ["cells"],
    },
    _createLabel(
      theme,
      ["copy", "records"],
      input.copy.records,
      [360, 536, 260, 12, 4],
    ),
  ];
}

function _getCountTotalSlots(
  context: Readonly<BoundaryBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const records = input.cells.reduce((sum, cell) => {
    return sum + cell.records;
  }, 0);
  const population = input.cells.reduce((sum, cell) => {
    return sum + cell.population;
  }, 0);
  return [
    ..._getTotalGridClearedSlots(context, records),
    {
      ..._createLabel(
        theme,
        ["totals", "population"],
        String(population),
        [650, 510, 250, 18, 1],
      ),
      fieldPath: ["cells"],
    },
    _createLabel(
      theme,
      ["copy", "population"],
      input.copy.population,
      [650, 536, 250, 12, 4],
    ),
  ];
}

function _getNormalizedRateSlots(
  context: Readonly<BoundaryBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  if (input.measure !== "normalized") {
    return [];
  }
  return [
    _createLabel(theme, ["copy", "per"], input.copy.per, [520, 90, 280, 12, 3]),
    _createLabel(
      theme,
      ["rateBase"],
      String(input.rateBase),
      [830, 90, 70, 16, 1],
    ),
  ];
}

function _createContextSlot(
  context: Readonly<BoundaryBuildContext>,
): WrappedTextSlot {
  const { input, theme } = context;
  const baseSlot = _createLabel(
    theme,
    ["copy", "context"],
    input.copy.context,
    [60, 32, 840, 16, 2],
  );
  const hasVisibleHeading = input.groupings.some((grouping) => {
    return grouping.label.trim().length > 0;
  });
  if (hasVisibleHeading) {
    return baseSlot;
  }
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: BOUNDARY_CANVAS_EDGES,
      obstacles: getBoundaryGridAndSeamObstacles(context, "all"),
    }),
    ...getBoundarySlotDiagnostic({
      theme,
      boxNeighbor: createBoundaryNeighbor("cells.grid", "sketch.box"),
      shapeNeighbor: createBoundaryNeighbor("seams.outlines", "sketch.shape"),
      motionNeighbor: createBoundaryNeighbor(
        "seams.lift",
        "motion.reveal.easing",
      ),
    }),
  };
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
    _createContextSlot(context),
    ...getBoundaryCellSlots(context),
    ...getBoundaryGroupingSlots(context),
    ..._getCountTotalSlots(context),
    ..._getNormalizedRateSlots(context),
  ];
  const gridObstacles = _getGridObstacles(context);
  return withStockTextClearance(slots, getBoundaryClearanceRelations(input))
    .map((slot) => {
      return _clearOneGridBelowSlot(context, slot, gridObstacles);
    })
    .map(_clampClearedSlot);
}
