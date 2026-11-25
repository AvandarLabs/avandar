import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { audienceMessages } from "../PublicationSnapshotSlice.controls";
import {
  SNAPSHOT_ITEM,
  SNAPSHOT_UNIT_HALF_STROKE,
  createSnapshotNeighbor,
  getSnapshotSlotDiagnostic,
  type SnapshotFramePose,
} from "../PublicationSnapshotSliceTextGeometry";
import { createClearedSnapshotSlot } from "./getSnapshotHeadingSlots";
import { getSnapshotObstacleBoxes } from "./getSnapshotObstacleBoxes";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { SnapshotBuildContext } from "./getSnapshotCellSlots";

/** Bounding rectangle and stroke half-width of one table cell frame. */
export type SnapshotCellInnerOptions = {
  x: number;
  y: number;
  width: number;
  halfStroke: number;
};

/** Returns inner rounded-rect bounds of `PublishedSnapshotFrame`. */
export function getPublishedFrameInnerRect(
  baseSlot: WrappedTextSlot,
  cellCornerRadius: number,
  deltaY = 0,
): StockTextRectangle {
  const frameTop = 142 - deltaY;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 416,
    height: 402,
    radius: cellCornerRadius,
    stroke: SNAPSHOT_UNIT_HALF_STROKE,
    top: frameTop,
  });
  return {
    x: 500 + SNAPSHOT_UNIT_HALF_STROKE + inset,
    y: frameTop + SNAPSHOT_UNIT_HALF_STROKE,
    width: Math.max(0.01, 416 - (SNAPSHOT_UNIT_HALF_STROKE + inset) * 2),
    height: 402 - SNAPSHOT_UNIT_HALF_STROKE * 2,
  };
}

function _getLiveEditBounds(
  context: Readonly<SnapshotBuildContext>,
  options: Readonly<SnapshotCellInnerOptions>,
  baseSlot: WrappedTextSlot,
): StockTextRectangle {
  const { timeline, metrics } = context;
  const obstacles = timeline
    .filter((pose) => {
      return pose.editTargetPostVisible && pose.underlineProgress > 0;
    })
    .map((pose) => {
      return {
        xMin: options.x + 5,
        xMax: options.x + 5 + (options.width - 10) * pose.underlineProgress,
        yMin: options.y + 66 - metrics.emphasisHalf,
        yMax: options.y + 66 + metrics.emphasisHalf,
      };
    });
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: options.x + options.halfStroke,
      top: options.y + options.halfStroke,
      right: options.x + options.width - options.halfStroke,
      bottom: options.y + 72 - options.halfStroke,
    },
    obstacles,
  });
}

/** Declares the post-edit target value slot clearing the write underline. */
export function createSnapshotLiveEditSlot(
  context: Readonly<SnapshotBuildContext>,
  options: Readonly<SnapshotCellInnerOptions>,
): WrappedTextSlot {
  const { input, theme } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SNAPSHOT_ITEM,
      ["liveEdit", "value"],
      input.liveEdit.value,
      options.x + 8,
      options.y + 23,
      options.width - 16,
      12,
      4,
    ),
    slotId: "liveEdit.value",
  };
  return {
    ...baseSlot,
    availableBounds: _getLiveEditBounds(context, options, baseSlot),
    ...getSnapshotSlotDiagnostic({
      theme,
      boxNeighbor: createSnapshotNeighbor("liveEdit.cell", "sketch.box"),
      shapeNeighbor: createSnapshotNeighbor(
        "liveEdit.underline",
        "sketch.shape",
      ),
      motionNeighbor: createSnapshotNeighbor(
        "liveEdit.reveal",
        "motion.reveal.easing",
      ),
      motionKinds: ["reveal"],
    }),
  };
}

function _getPreSettledHeadingObstacles(
  context: Readonly<SnapshotBuildContext>,
  snapshotHeadingSlots: readonly WrappedTextSlot[],
): StockObstacleBox[] {
  const earlyPoses = context.timeline.filter((pose) => {
    return (
      pose.publicationLabelVisible &&
      pose.snapshotHeadingsVisible &&
      pose.snapshotHeadingY < 176
    );
  });
  return earlyPoses.flatMap((pose) => {
    const deltaY = pose.snapshotHeadingY - 176;
    return snapshotHeadingSlots.flatMap((headingSlot) => {
      return getStockSlotLineBounds(headingSlot).map((band) => {
        return {
          xMin: band.xMin,
          xMax: band.xMax,
          yMin: band.yMin + deltaY,
          yMax: band.yMax + deltaY,
        };
      });
    });
  });
}

function _getPublicationLabelBounds(
  context: Readonly<SnapshotBuildContext>,
  labelBase: WrappedTextSlot,
  snapshotHeadingSlots: readonly WrappedTextSlot[],
): StockTextRectangle {
  const { input, metrics, timeline } = context;
  const frame = getPublishedFrameInnerRect(labelBase, metrics.cellCornerRadius);
  const obstacles = [
    ...getSnapshotObstacleBoxes({
      input,
      timeline,
      metrics,
      isSlotVisible: (pose) => {
        return pose.publicationLabelVisible;
      },
      includePublishedFrameOuter: false,
    }),
    ..._getPreSettledHeadingObstacles(context, snapshotHeadingSlots),
  ];
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(labelBase),
    initial: {
      left: frame.x,
      top: frame.y,
      right: frame.x + frame.width,
      bottom: frame.y + frame.height,
    },
    obstacles,
  });
}

function _createPublicationLabelSlot(
  context: Readonly<SnapshotBuildContext>,
  snapshotHeadingSlots: readonly WrappedTextSlot[],
): WrappedTextSlot {
  const { input, theme } = context;
  const labelBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SNAPSHOT_ITEM,
      ["publication", "label"],
      input.publication.label,
      508,
      153,
      400,
      14,
      2,
    ),
    slotId: "publication.label",
  };
  return {
    ...labelBase,
    availableBounds: _getPublicationLabelBounds(
      context,
      labelBase,
      snapshotHeadingSlots,
    ),
    ...getSnapshotSlotDiagnostic({
      theme,
      boxNeighbor: createSnapshotNeighbor("published.frame", "sketch.box"),
      motionNeighbor: createSnapshotNeighbor(
        "publication.label",
        "motion.reveal.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

/**
 * Declares publication label, revision, and explicit audience slots for
 * `publication-snapshot-slice`.
 */
export function getSnapshotMetadataSlots(
  context: Readonly<SnapshotBuildContext>,
  snapshotHeadingSlots: readonly WrappedTextSlot[],
): WrappedTextSlot[] {
  const { input } = context;
  const isFrameVisible = (pose: Readonly<SnapshotFramePose>) => {
    return pose.frameVisible;
  };
  return [
    _createPublicationLabelSlot(context, snapshotHeadingSlots),
    createClearedSnapshotSlot(context, {
      slotId: "publication.revision",
      fieldPath: ["publication", "revision"],
      text: input.publication.revision,
      x: 508,
      y: 558,
      width: 400,
      fontSize: 14,
      maxLines: 2,
      isSlotVisible: isFrameVisible,
      includePublishedFrameOuter: true,
      boxNeighborId: "published.frame",
      motionNeighborId: "publication.metadata",
      motionKinds: ["reveal"],
    }),
    createClearedSnapshotSlot(context, {
      slotId: "publication.audience",
      fieldPath: ["publication", "audience"],
      text: audienceMessages[input.publication.audience].message,
      x: 508,
      y: 596,
      width: 400,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: isFrameVisible,
      includePublishedFrameOuter: true,
      motionNeighborId: "publication.metadata",
      motionKinds: ["reveal"],
    }),
  ];
}
