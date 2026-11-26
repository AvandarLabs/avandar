import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_REGROUPING_ITEM,
  createBoundaryNeighbor,
  getBoundarySlotDiagnostic,
  getBoundaryZoneFirstCell,
  getBoundaryZoneKeyObstacle,
  type BoundaryFramePose,
  type BoundaryThemeMetrics,
} from "../BoundaryRegroupingEffectTextGeometry";
import { getGroupingFromCells } from "../getGroupingFromCells";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BoundaryRegroupingEffect.schema";

/** Shared theme, timeline, and seam metrics for Boundary Regrouping slots. */
export type BoundaryBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly BoundaryFramePose[];
  metrics: Readonly<BoundaryThemeMetrics>;
};

function _getAllZoneKeyObstacles(input: Readonly<Input>): StockObstacleBox[] {
  return ([0, 1] as const).flatMap((groupingIndex) => {
    return getGroupingFromCells({ input, index: groupingIndex }).map((zone) => {
      return getBoundaryZoneKeyObstacle(getBoundaryZoneFirstCell(zone.cells));
    });
  });
}

function _finalizeCellSlot(
  context: Readonly<BoundaryBuildContext>,
  baseSlot: WrappedTextSlot,
  cell: Readonly<Input["cells"][number]>,
  keyObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const inset = context.metrics.borderInset;
  const x = 60 + cell.column * 120;
  const y = 150 + cell.row * 110;
  const initial: StockBoundsEdges = {
    left: x + inset,
    top: y + inset,
    right: x + 120 - inset,
    bottom: y + 110 - inset,
  };
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial,
      obstacles: keyObstacles,
    }),
    ...getBoundarySlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createBoundaryNeighbor("cells.grid", "sketch.box"),
      shapeNeighbor: createBoundaryNeighbor("seams.outlines", "sketch.shape"),
      motionNeighbor: createBoundaryNeighbor(
        "seams.lift",
        "motion.reveal.easing",
      ),
    }),
  };
}

function _createCellValuesSlot(
  context: Readonly<BoundaryBuildContext>,
  cell: Readonly<Input["cells"][number]>,
  index: number,
  keyObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const x = 60 + cell.column * 120;
  const y = 150 + cell.row * 110;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      BOUNDARY_REGROUPING_ITEM,
      ["cells", index, "values"],
      `${cell.records} / ${cell.population}`,
      x + 10,
      y + 90,
      100,
      12,
      1,
    ),
    fieldPath: ["cells", index, "records"],
  };
  return _finalizeCellSlot(context, baseSlot, cell, keyObstacles);
}

function _createOneCellSlots(
  context: Readonly<BoundaryBuildContext>,
  cell: Readonly<Input["cells"][number]>,
  index: number,
  keyObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const x = 60 + cell.column * 120;
  const y = 150 + cell.row * 110;
  const labelSlot = _finalizeCellSlot(
    context,
    getStockLabelSlot(
      context.theme,
      BOUNDARY_REGROUPING_ITEM,
      ["cells", index, "label"],
      cell.label,
      x + 10,
      y + 25,
      100,
      12,
      4,
    ),
    cell,
    keyObstacles,
  );
  return context.input.showCellValues
    ? [labelSlot, _createCellValuesSlot(context, cell, index, keyObstacles)]
    : [labelSlot];
}

/** Declares atomic cell labels and optional values inside each cell. */
export function getBoundaryCellSlots(
  context: Readonly<BoundaryBuildContext>,
): WrappedTextSlot[] {
  const keyObstacles = _getAllZoneKeyObstacles(context.input);
  return context.input.cells.flatMap((cell, index) => {
    return _createOneCellSlots(context, cell, index, keyObstacles);
  });
}
