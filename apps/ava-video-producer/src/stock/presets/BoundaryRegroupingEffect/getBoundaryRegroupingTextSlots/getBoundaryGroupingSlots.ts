import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_CANVAS_EDGES,
  BOUNDARY_REGROUPING_ITEM,
  createBoundaryNeighbor,
  getBoundaryCircleBounds,
  getBoundarySlotDiagnostic,
  getBoundaryZoneFirstCell,
  getBoundaryZoneKeyObstacle,
} from "../BoundaryRegroupingEffectTextGeometry";
import { getGroupingFromCells } from "../getGroupingFromCells";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { BoundaryBuildContext } from "./getBoundaryCellSlots";

type ZoneSummary = ReturnType<typeof getGroupingFromCells>[number];

const ZONE_KEY_INNER_RADIUS = 8.5;

function _getSeamTopBoxes(
  zones: readonly ZoneSummary[],
  offsetY: number,
  seamHalf: number,
): StockObstacleBox[] {
  return zones.map((zone) => {
    const columns = zone.cells.map((cell) => {
      return cell.column;
    });
    const rows = zone.cells.map((cell) => {
      return cell.row;
    });
    const topY = 150 + Math.min(...rows) * 110 + offsetY;
    return {
      xMin: 60 + Math.min(...columns) * 120 - seamHalf,
      xMax: 60 + (Math.max(...columns) + 1) * 120 + seamHalf,
      yMin: topY - seamHalf,
      yMax: topY + seamHalf,
    };
  });
}

function _getVisibleSeamObstacles(
  context: Readonly<BoundaryBuildContext>,
  groupingIndex: 0 | 1 | "all",
): StockObstacleBox[] {
  const { input, timeline, metrics } = context;
  const zones0 = getGroupingFromCells({ input, index: 0 });
  const zones1 = getGroupingFromCells({ input, index: 1 });
  return timeline.flatMap((pose) => {
    const active =
      groupingIndex === "all" ||
      (groupingIndex === 0 ? pose.frame < 72 : pose.frame >= 72);
    if (!active) {
      return [];
    }
    return [
      ...(pose.seam0Visible
        ? _getSeamTopBoxes(zones0, pose.seam0Y, metrics.seamHalf)
        : []),
      ...(pose.seam1Visible
        ? _getSeamTopBoxes(zones1, pose.seam1Y, metrics.seamHalf)
        : []),
    ];
  });
}

/** Collects cell, key badge, and lifted seam obstacles for active frames. */
export function getBoundaryGridAndSeamObstacles(
  context: Readonly<BoundaryBuildContext>,
  groupingIndex: 0 | 1 | "all",
): StockObstacleBox[] {
  const { input, metrics } = context;
  const cellBoxes = input.cells.map((cell) => {
    const x = 60 + cell.column * 120;
    const y = 150 + cell.row * 110;
    return {
      xMin: x - metrics.borderInset,
      xMax: x + 120 + metrics.borderInset,
      yMin: y - metrics.borderInset,
      yMax: y + 110 + metrics.borderInset,
    };
  });
  const indices: ReadonlyArray<0 | 1> =
    groupingIndex === "all" ? [0, 1] : [groupingIndex];
  const keyBoxes = indices.flatMap((index) => {
    return getGroupingFromCells({ input, index }).map((zone) => {
      return getBoundaryZoneKeyObstacle(getBoundaryZoneFirstCell(zone.cells));
    });
  });
  return [
    ...cellBoxes,
    ...keyBoxes,
    ..._getVisibleSeamObstacles(context, groupingIndex),
  ];
}

function _getGroupingHeadingSlot(
  context: Readonly<BoundaryBuildContext>,
  groupingIndex: 0 | 1,
): WrappedTextSlot {
  const { input, theme } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    BOUNDARY_REGROUPING_ITEM,
    ["groupings", groupingIndex, "label"],
    input.groupings[groupingIndex].label,
    60,
    90,
    360,
    16,
    3,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: BOUNDARY_CANVAS_EDGES,
      obstacles: getBoundaryGridAndSeamObstacles(context, groupingIndex),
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

function _createZoneCellKeySlot(
  context: Readonly<BoundaryBuildContext>,
  prefix: readonly [string, number, string, number],
  zone: Readonly<ZoneSummary>,
): WrappedTextSlot {
  const firstCell = getBoundaryZoneFirstCell(zone.cells);
  const cellKeyBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      BOUNDARY_REGROUPING_ITEM,
      [...prefix, "cellKey"],
      String(zone.zoneIndex + 1),
      66 + firstCell.column * 120,
      154 + firstCell.row * 110,
      16,
      12,
      1,
    ),
    fieldPath: [...prefix, "id"],
  };
  return {
    ...cellKeyBase,
    availableBounds: getBoundaryCircleBounds({
      slot: cellKeyBase,
      centerX: 70 + firstCell.column * 120,
      centerY: 150 + firstCell.row * 110,
      innerRadius: ZONE_KEY_INNER_RADIUS,
    }),
    ...getBoundarySlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createBoundaryNeighbor("zones.keyBadge", "sketch.shape"),
    }),
  };
}

function _createZoneMetricSlots(
  context: Readonly<BoundaryBuildContext>,
  prefix: readonly [string, number, string, number],
  zone: Readonly<ZoneSummary>,
  summaryY: number,
): WrappedTextSlot[] {
  const { theme } = context;
  return [
    {
      ...getStockLabelSlot(
        theme,
        BOUNDARY_REGROUPING_ITEM,
        [...prefix, "fraction"],
        `${zone.records} / ${zone.population}`,
        520,
        summaryY + 44,
        370,
        16,
        1,
      ),
      fieldPath: [...prefix, "cellIds"],
    },
    {
      ...getStockLabelSlot(
        theme,
        BOUNDARY_REGROUPING_ITEM,
        [...prefix, "value"],
        String(zone.value),
        520,
        summaryY + 71,
        370,
        18,
        1,
      ),
      fieldPath: [...prefix, "cellIds"],
    },
  ];
}

function _createZoneLedgerSlots(
  context: Readonly<BoundaryBuildContext>,
  prefix: readonly [string, number, string, number],
  zone: Readonly<ZoneSummary>,
): WrappedTextSlot[] {
  const { theme } = context;
  const summaryY = 160 + zone.zoneIndex * 108;
  return [
    {
      ...getStockLabelSlot(
        theme,
        BOUNDARY_REGROUPING_ITEM,
        [...prefix, "summaryKey"],
        String(zone.zoneIndex + 1),
        480,
        summaryY,
        24,
        14,
        1,
      ),
      fieldPath: [...prefix, "id"],
    },
    getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      [...prefix, "label"],
      zone.label,
      520,
      summaryY,
      370,
      14,
      2,
    ),
    ..._createZoneMetricSlots(context, prefix, zone, summaryY),
  ];
}

function _getZoneSlots(
  context: Readonly<BoundaryBuildContext>,
  groupingIndex: 0 | 1,
  zone: Readonly<ZoneSummary>,
): WrappedTextSlot[] {
  const prefix = ["groupings", groupingIndex, "zones", zone.zoneIndex] as const;
  return [
    _createZoneCellKeySlot(context, prefix, zone),
    ..._createZoneLedgerSlots(context, prefix, zone),
  ];
}

/** Declares heading, zone badge, and ledger slots for both groupings. */
export function getBoundaryGroupingSlots(
  context: Readonly<BoundaryBuildContext>,
): WrappedTextSlot[] {
  return ([0, 1] as const).flatMap((groupingIndex) => {
    const zones = getGroupingFromCells({
      input: context.input,
      index: groupingIndex,
    });
    return [
      _getGroupingHeadingSlot(context, groupingIndex),
      ...zones.flatMap((zone) => {
        return _getZoneSlots(context, groupingIndex, zone);
      }),
    ];
  });
}
