import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SNAPSHOT_ITEM,
  createSnapshotNeighbor,
  getSnapshotSlotDiagnostic,
  type SnapshotFramePose,
} from "../PublicationSnapshotSliceTextGeometry";
import { getPublishedFrameInnerRect } from "./getSnapshotMetadataSlots";
import { getSnapshotObstacleBoxes } from "./getSnapshotObstacleBoxes";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { SnapshotBuildContext } from "./getSnapshotCellSlots";

/** Specification for one obstacle-cleared publication-snapshot slot. */
export type SnapshotLabelSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isSlotVisible: (pose: Readonly<SnapshotFramePose>) => boolean;
  includePublishedFrameOuter: boolean;
  boxNeighborId?: string;
  motionNeighborId?: string;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getSlotDiagnostic(
  context: Readonly<SnapshotBuildContext>,
  spec: Readonly<SnapshotLabelSpec>,
): ReturnType<typeof getSnapshotSlotDiagnostic> {
  const motionKinds = spec.motionKinds ?? ["reveal"];
  const motionToken = motionKinds.includes("travel")
    ? "motion.travel.easing"
    : "motion.reveal.easing";
  return getSnapshotSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: spec.boxNeighborId
      ? createSnapshotNeighbor(spec.boxNeighborId, "sketch.box")
      : undefined,
    motionNeighbor: spec.motionNeighborId
      ? createSnapshotNeighbor(spec.motionNeighborId, motionToken)
      : undefined,
    motionKinds,
  });
}

/** Builds one wrapped slot cleared against coexisting snapshot obstacles. */
export function createClearedSnapshotSlot(
  context: Readonly<SnapshotBuildContext>,
  spec: Readonly<SnapshotLabelSpec>,
): WrappedTextSlot {
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      SNAPSHOT_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
  const obstacles = getSnapshotObstacleBoxes({
    input: context.input,
    timeline: context.timeline,
    metrics: context.metrics,
    isSlotVisible: spec.isSlotVisible,
    includePublishedFrameOuter: spec.includePublishedFrameOuter,
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ..._getSlotDiagnostic(context, spec),
  };
}

function _getSnapshotHeadingBounds(
  context: Readonly<SnapshotBuildContext>,
  baseSlot: WrappedTextSlot,
): StockTextRectangle {
  const { input, metrics, timeline } = context;
  const visiblePoses = timeline.filter((pose) => {
    return pose.snapshotHeadingsVisible;
  });
  const frameBounds = visiblePoses.reduce<StockTextRectangle>(
    (current, pose) => {
      const deltaY = pose.snapshotHeadingY - 176;
      return getIntersectedStockBounds(
        current,
        getPublishedFrameInnerRect(baseSlot, metrics.cellCornerRadius, deltaY),
      );
    },
    STOCK_TEXT_CANVAS,
  );
  const obstacles = getSnapshotObstacleBoxes({
    input,
    timeline,
    metrics,
    isSlotVisible: (pose) => {
      return pose.snapshotHeadingsVisible;
    },
    includePublishedFrameOuter: false,
    getDeltaY: (pose) => {
      return pose.snapshotHeadingY - 176;
    },
  });
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: frameBounds.x,
      top: frameBounds.y,
      right: frameBounds.x + frameBounds.width,
      bottom: frameBounds.y + frameBounds.height,
    },
    obstacles,
  });
}

function _buildSnapshotColumnHeadingSlot(
  context: Readonly<SnapshotBuildContext>,
  columnIndex: number,
  selectedIndex: number,
): WrappedTextSlot {
  const { input, theme } = context;
  const destinationWidth = 400 / input.selection.columnIds.length;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SNAPSHOT_ITEM,
      ["table", "columns", columnIndex, "label"],
      input.table.columns[columnIndex].label,
      516 + selectedIndex * destinationWidth,
      176,
      destinationWidth - 16,
      12,
      4,
    ),
    slotId: `snapshot.columns.${selectedIndex}.label`,
  };
  return {
    ...baseSlot,
    availableBounds: _getSnapshotHeadingBounds(context, baseSlot),
    ...getSnapshotSlotDiagnostic({
      theme,
      boxNeighbor: createSnapshotNeighbor("published.frame", "sketch.box"),
      motionNeighbor: createSnapshotNeighbor(
        "snapshot.heading",
        "motion.travel.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

function _buildColumnHeadingEntry(
  context: Readonly<SnapshotBuildContext>,
  columnIndex: number,
): WrappedTextSlot[] {
  const { input } = context;
  const column = input.table.columns[columnIndex];
  const selectedIndex = input.selection.columnIds.indexOf(column.id);
  const sourceWidth = 400 / input.table.columns.length;
  const sourceSlot =
    input.showExcludedCells || selectedIndex >= 0
      ? [
          createClearedSnapshotSlot(context, {
            slotId: `source.columns.${columnIndex}.label`,
            fieldPath: ["table", "columns", columnIndex, "label"],
            text: column.label,
            x: 60 + columnIndex * sourceWidth,
            y: 176,
            width: sourceWidth - 16,
            fontSize: 12,
            maxLines: 4,
            isSlotVisible: (pose) => {
              return pose.rootVisible;
            },
            includePublishedFrameOuter: true,
            motionNeighborId: "root.reveal",
            motionKinds: ["reveal"],
          }),
        ]
      : [];
  return selectedIndex >= 0
    ? [
        ...sourceSlot,
        _buildSnapshotColumnHeadingSlot(context, columnIndex, selectedIndex),
      ]
    : sourceSlot;
}

/**
 * Declares source and snapshot column heading slots for
 * `publication-snapshot-slice`.
 */
export function getSnapshotHeadingSlots(
  context: Readonly<SnapshotBuildContext>,
): WrappedTextSlot[] {
  return context.input.table.columns.flatMap((_col, index) => {
    return _buildColumnHeadingEntry(context, index);
  });
}
