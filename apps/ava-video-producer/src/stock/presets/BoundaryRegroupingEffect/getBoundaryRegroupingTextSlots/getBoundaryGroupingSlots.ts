import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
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

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

const ZONE_KEY_INNER_RADIUS = 8.5;

function _getGridAndSeamObstacles(
  context: Readonly<BoundaryBuildContext>,
  groupingIndex: 0 | 1,
): StockObstacleBox[] {
  const { input, timeline, metrics } = context;
  const zones = getGroupingFromCells({ input, index: groupingIndex });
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
  const keyBoxes = zones.map((zone) => {
    return getBoundaryZoneKeyObstacle(getBoundaryZoneFirstCell(zone.cells));
  });
  const seamBoxes = timeline.flatMap((pose) => {
    const isActive =
      groupingIndex === 0
        ? pose.frame < 72 && pose.seam0Visible
        : pose.frame >= 72 && pose.seam1Visible;
    if (!isActive) {
      return [];
    }
    const offsetY = groupingIndex === 0 ? pose.seam0Y : pose.seam1Y;
    return zones.map((zone) => {
      const minCol = Math.min(
        ...zone.cells.map((cell) => {
          return cell.column;
        }),
      );
      const maxCol = Math.max(
        ...zone.cells.map((cell) => {
          return cell.column;
        }),
      );
      const minRow = Math.min(
        ...zone.cells.map((cell) => {
          return cell.row;
        }),
      );
      const topY = 150 + minRow * 110 + offsetY;
      return {
        xMin: 60 + minCol * 120 - metrics.seamHalf,
        xMax: 60 + (maxCol + 1) * 120 + metrics.seamHalf,
        yMin: topY - metrics.seamHalf,
        yMax: topY + metrics.seamHalf,
      };
    });
  });
  return [...cellBoxes, ...keyBoxes, ...seamBoxes];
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
      initial: CANVAS_EDGES,
      obstacles: _getGridAndSeamObstacles(context, groupingIndex),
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

function _getZoneSlots(
  context: Readonly<BoundaryBuildContext>,
  groupingIndex: 0 | 1,
  zone: ReturnType<typeof getGroupingFromCells>[number],
): WrappedTextSlot[] {
  const { theme } = context;
  const firstCell = getBoundaryZoneFirstCell(zone.cells);
  const summaryY = 160 + zone.zoneIndex * 108;
  const keyLabel = String(zone.zoneIndex + 1);
  const prefix = ["groupings", groupingIndex, "zones", zone.zoneIndex] as const;
  const cellKeyBase = {
    ...getStockLabelSlot(
      theme,
      BOUNDARY_REGROUPING_ITEM,
      [...prefix, "cellKey"],
      keyLabel,
      66 + firstCell.column * 120,
      154 + firstCell.row * 110,
      16,
      12,
      1,
    ),
    fieldPath: [...prefix, "id"],
  };
  const cellKeySlot: WrappedTextSlot = {
    ...cellKeyBase,
    availableBounds: getBoundaryCircleBounds({
      slot: cellKeyBase,
      centerX: 70 + firstCell.column * 120,
      centerY: 150 + firstCell.row * 110,
      innerRadius: ZONE_KEY_INNER_RADIUS,
    }),
    ...getBoundarySlotDiagnostic({
      theme,
      shapeNeighbor: createBoundaryNeighbor("zones.keyBadge", "sketch.shape"),
    }),
  };
  return [
    cellKeySlot,
    {
      ...getStockLabelSlot(
        theme,
        BOUNDARY_REGROUPING_ITEM,
        [...prefix, "summaryKey"],
        keyLabel,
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
