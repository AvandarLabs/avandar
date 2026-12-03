import { propEq } from "@avandar/utils";
import {
  SNAPSHOT_UNIT_HALF_STROKE,
  type SnapshotFramePose,
  type SnapshotThemeMetrics,
} from "../PublicationSnapshotSliceTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PublicationSnapshotSlice.schema";

type SnapshotObstacleOptions = {
  input: Input;
  timeline: readonly SnapshotFramePose[];
  metrics: Readonly<SnapshotThemeMetrics>;
  isSlotVisible: (pose: Readonly<SnapshotFramePose>) => boolean;
  includePublishedFrameOuter: boolean;
  getDeltaY?: (pose: Readonly<SnapshotFramePose>) => number;
};

const PUBLISHED_FRAME_OUTER: StockObstacleBox = {
  xMin: 500 - SNAPSHOT_UNIT_HALF_STROKE,
  xMax: 916 + SNAPSHOT_UNIT_HALF_STROKE,
  yMin: 142 - SNAPSHOT_UNIT_HALF_STROKE,
  yMax: 544 + SNAPSHOT_UNIT_HALF_STROKE,
};

function _getSourceCellOuterBoxes(
  input: Readonly<Input>,
  metrics: Readonly<SnapshotThemeMetrics>,
): StockObstacleBox[] {
  const sourceWidth = 400 / input.table.columns.length;
  const maxHalf = Math.max(metrics.hairlineHalf, metrics.defaultHalf);
  const selectedRowIds = new Set(input.selection.rowIds);
  const selectedColumnIds = new Set(input.selection.columnIds);
  return input.table.rows.flatMap((row, rowIndex) => {
    return input.table.columns.flatMap((column, columnIndex) => {
      const selected =
        selectedRowIds.has(row.id) && selectedColumnIds.has(column.id);
      if (!selected && !input.showExcludedCells) {
        return [];
      }
      const half = selected ? maxHalf : metrics.hairlineHalf;
      const x = 52 + columnIndex * sourceWidth;
      const y = 240 + rowIndex * 72;
      return [
        {
          xMin: x - half,
          xMax: x + sourceWidth + half,
          yMin: y - half,
          yMax: y + 72 + half,
        },
      ];
    });
  });
}

function _getRowGuideBoxesForPose(
  input: Readonly<Input>,
  pose: Readonly<SnapshotFramePose>,
  defaultHalf: number,
): StockObstacleBox[] {
  return input.selection.rowIds.flatMap((rowId, selectedRow) => {
    if (!pose.selectedRowGuideVisible[selectedRow]) {
      return [];
    }
    const sourceRow = Math.max(
      0,
      input.table.rows.findIndex(propEq("id", rowId)),
    );
    const sourceY = 276 + sourceRow * 72;
    const copyY = pose.selectedRowGuideY[selectedRow];
    return [
      {
        xMin: 452,
        xMax: 480 + defaultHalf,
        yMin: sourceY - defaultHalf,
        yMax: sourceY + defaultHalf,
      },
      {
        xMin: 480 - defaultHalf,
        xMax: 480 + defaultHalf,
        yMin: Math.min(sourceY, copyY) - defaultHalf,
        yMax: Math.max(sourceY, copyY) + defaultHalf,
      },
      {
        xMin: 480 - defaultHalf,
        xMax: 508,
        yMin: copyY - defaultHalf,
        yMax: copyY + defaultHalf,
      },
    ];
  });
}

function _getSnapshotCellBoxesForPose(
  input: Readonly<Input>,
  pose: Readonly<SnapshotFramePose>,
  metrics: Readonly<SnapshotThemeMetrics>,
): StockObstacleBox[] {
  const destinationWidth = 400 / input.selection.columnIds.length;
  const maxHalf = Math.max(metrics.hairlineHalf, metrics.defaultHalf);
  return input.selection.rowIds.flatMap((_rowId, selectedRow) => {
    if (!pose.selectedRowVisible[selectedRow]) {
      return [];
    }
    const y = pose.selectedRowY[selectedRow];
    return input.selection.columnIds.map((_colId, selectedCol) => {
      const x = 508 + selectedCol * destinationWidth;
      return {
        xMin: x - maxHalf,
        xMax: x + destinationWidth + maxHalf,
        yMin: y - maxHalf,
        yMax: y + 72 + maxHalf,
      };
    });
  });
}

function _shiftBoxesByY(
  boxes: readonly StockObstacleBox[],
  deltaY: number,
): StockObstacleBox[] {
  if (deltaY === 0) {
    return [...boxes];
  }
  return boxes.map((box) => {
    return {
      xMin: box.xMin,
      xMax: box.xMax,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

/**
 * Collects every coexisting published frame, row guide, source cell, and
 * snapshot cell obstacle box across `timeline`.
 */
export function getSnapshotObstacleBoxes(
  options: Readonly<SnapshotObstacleOptions>,
): StockObstacleBox[] {
  const {
    input,
    timeline,
    metrics,
    isSlotVisible,
    includePublishedFrameOuter,
    getDeltaY,
  } = options;
  const visiblePoses = timeline.filter(isSlotVisible);
  if (visiblePoses.length === 0) {
    return [];
  }
  const sourceCells = _getSourceCellOuterBoxes(input, metrics);
  const baseBoxes = getDeltaY ? [] : sourceCells;
  return [
    ...baseBoxes,
    ...visiblePoses.flatMap((pose) => {
      const deltaY = getDeltaY ? getDeltaY(pose) : 0;
      const poseBoxes: StockObstacleBox[] = [
        ...(getDeltaY ? sourceCells : []),
        ...(includePublishedFrameOuter && pose.frameVisible
          ? [PUBLISHED_FRAME_OUTER]
          : []),
        ..._getRowGuideBoxesForPose(input, pose, metrics.defaultHalf),
        ..._getSnapshotCellBoxesForPose(input, pose, metrics),
      ];
      return _shiftBoxesByY(poseBoxes, deltaY);
    }),
  ];
}
