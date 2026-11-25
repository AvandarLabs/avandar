import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  TRANSFER_FOLIO_END_X,
  TRANSFER_ITEM,
  TRANSFER_UNIT_HALF_STROKE,
  createTransferNeighbor,
  getTransferSlotDiagnostic,
  type TransferFramePose,
  type TransferThemeMetrics,
} from "../PortableWorkTransferTextGeometry";
import { getTransferOwnerBoxesForPose } from "./getTransferObstacleBoxes";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { TransferBuildContext } from "./getTransferArtifactSlots";

type ClearOwnerOptions = {
  baseSlot: WrappedTextSlot;
  initialRect: Readonly<StockTextRectangle>;
  poses: readonly TransferFramePose[];
  getDeltaX: (pose: Readonly<TransferFramePose>) => number;
  metrics: Readonly<TransferThemeMetrics>;
  closedFolioHeight?: number;
};

/** Returns timeline poses where copy `index` is visibly painted uncovered. */
export function getVisibleTransferCopyPoses(
  timeline: readonly TransferFramePose[],
  index: number,
): TransferFramePose[] {
  return timeline.filter((pose) => {
    const copyX = pose.copyXs[index];
    const isCovered =
      pose.isCoverClosed &&
      copyX >= pose.folioX &&
      copyX + 240 <= pose.folioX + 264;
    return pose.copiesVisible && !isCovered;
  });
}

/** Returns inner rounded-rect bounds of the transfer folio container. */
export function getTransferFolioInnerRect(
  baseSlot: WrappedTextSlot,
  folioX: number,
  folioHeight: number,
  metrics: Readonly<TransferThemeMetrics>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 264,
    height: folioHeight,
    radius: metrics.cellCornerRadius,
    stroke: metrics.defaultHalf,
    top: 198,
  });
  return {
    x: folioX + metrics.defaultHalf + inset,
    y: 198 + metrics.defaultHalf,
    width: Math.max(0.01, 264 - (metrics.defaultHalf + inset) * 2),
    height: folioHeight - metrics.defaultHalf * 2,
  };
}

function _getPoseForegroundBoxes(
  pose: Readonly<TransferFramePose>,
  deltaX: number,
  metrics: Readonly<TransferThemeMetrics>,
  closedFolioHeight: number | undefined,
): StockObstacleBox[] {
  const ownerBoxes = getTransferOwnerBoxesForPose(pose, metrics).map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin,
      yMax: box.yMax,
    };
  });
  if (closedFolioHeight === undefined || !pose.isCoverClosed) {
    return ownerBoxes;
  }
  return [
    ...ownerBoxes,
    {
      xMin: pose.folioX - TRANSFER_UNIT_HALF_STROKE - deltaX,
      xMax: pose.folioX + 264 + TRANSFER_UNIT_HALF_STROKE - deltaX,
      yMin: 198 - TRANSFER_UNIT_HALF_STROKE,
      yMax: 198 + closedFolioHeight + TRANSFER_UNIT_HALF_STROKE,
    },
  ];
}

/** Tightens an artifact rectangle against moving owner and closed cover. */
export function getBoundsClearedOfTransferOwner(
  options: Readonly<ClearOwnerOptions>,
): StockTextRectangle {
  const {
    baseSlot,
    initialRect,
    poses,
    getDeltaX,
    metrics,
    closedFolioHeight,
  } = options;
  const shiftedObstacles = poses.flatMap((pose) => {
    return _getPoseForegroundBoxes(
      pose,
      getDeltaX(pose),
      metrics,
      closedFolioHeight,
    );
  });
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: initialRect.x,
      top: initialRect.y,
      right: initialRect.x + initialRect.width,
      bottom: initialRect.y + initialRect.height,
    },
    obstacles: shiftedObstacles,
  });
}

function _getCoverBaseInnerRect(
  context: Readonly<TransferBuildContext>,
  baseSlot: WrappedTextSlot,
): StockTextRectangle {
  const { input, metrics } = context;
  const folioHeight = input.artifacts.length * 86 + 10;
  const coverInset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 264,
    height: folioHeight,
    radius: metrics.cellCornerRadius,
    stroke: TRANSFER_UNIT_HALF_STROKE,
    top: 198,
  });
  const coverRect: StockTextRectangle = {
    x: TRANSFER_FOLIO_END_X + TRANSFER_UNIT_HALF_STROKE + coverInset,
    y: 198 + TRANSFER_UNIT_HALF_STROKE,
    width: Math.max(0.01, 264 - (TRANSFER_UNIT_HALF_STROKE + coverInset) * 2),
    height: folioHeight - TRANSFER_UNIT_HALF_STROKE * 2,
  };
  return getIntersectedStockBounds(
    coverRect,
    getTransferFolioInnerRect(
      baseSlot,
      TRANSFER_FOLIO_END_X,
      folioHeight,
      metrics,
    ),
  );
}

function _getCoverBoundsAcrossPoses(
  context: Readonly<TransferBuildContext>,
  baseSlot: WrappedTextSlot,
): StockTextRectangle {
  const { timeline, metrics } = context;
  const closedPoses = timeline.filter((pose) => {
    return pose.isCoverClosed;
  });
  const cleared = getBoundsClearedOfTransferOwner({
    baseSlot,
    initialRect: _getCoverBaseInnerRect(context, baseSlot),
    poses: closedPoses,
    getDeltaX: (pose) => {
      return pose.folioX - TRANSFER_FOLIO_END_X;
    },
    metrics,
  });
  return closedPoses.reduce<StockTextRectangle>((current, pose) => {
    const deltaX = pose.folioX - TRANSFER_FOLIO_END_X;
    return getIntersectedStockBounds(current, {
      x: -deltaX,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, cleared);
}

function _buildCoverRowSlot(
  context: Readonly<TransferBuildContext>,
  index: number,
): WrappedTextSlot {
  const { input, theme } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      TRANSFER_ITEM,
      ["artifacts", index, "label"],
      input.artifacts[index].label,
      TRANSFER_FOLIO_END_X + 22,
      238 + index * 86,
      220,
      14,
      3,
    ),
    slotId: `artifacts.${index}.cover.label`,
  };
  return {
    ...baseSlot,
    availableBounds: _getCoverBoundsAcrossPoses(context, baseSlot),
    ...getTransferSlotDiagnostic({
      theme,
      boxNeighbor: createTransferNeighbor("folio.cover", "sketch.box"),
      motionNeighbor: createTransferNeighbor(
        "folio.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/**
 * Declares exterior manifest slots painted on the closed folio cover for
 * `portable-work-transfer`.
 */
export function getTransferCoverSlots(
  context: Readonly<TransferBuildContext>,
): WrappedTextSlot[] {
  const hasClosedCover = context.timeline.some((pose) => {
    return pose.isCoverClosed;
  });
  if (!hasClosedCover) {
    return [];
  }
  return context.input.artifacts.map((_artifact, index) => {
    return _buildCoverRowSlot(context, index);
  });
}
