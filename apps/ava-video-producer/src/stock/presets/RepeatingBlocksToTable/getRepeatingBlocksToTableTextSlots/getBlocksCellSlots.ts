import { propEq } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  BLOCKS_CELL_HEIGHT,
  BLOCKS_ITEM,
  BLOCKS_UNIT_HALF_STROKE,
  createBlocksBounds,
  createBlocksNeighbor,
  getBlocksBandsEnvelope,
  getBlocksCellPoseFromTheme,
  getBlocksSlotDiagnostic,
  getBlocksVerticalBands,
  type BlocksCellPose,
  type BlocksLineBand,
  type BlocksThemeMetrics,
} from "../RepeatingBlocksTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";

const SAMPLE_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getCellText(
  input: Readonly<Input>,
  blockIndex: number,
  fieldIndex: number,
): string {
  const fieldId = input.fields[fieldIndex].id;
  const cell = input.blocks[blockIndex].cells.find(propEq("fieldId", fieldId));
  return cell?.text ?? input.missingLabel;
}

/** Computes rounded-corner and canvas bounds for one cell pose label. */
export function getBlocksCellPoseLabelBounds(
  slot: WrappedTextSlot,
  pose: Readonly<BlocksCellPose>,
  metrics: BlocksThemeMetrics,
): StockTextRectangle {
  const cardTop = pose.y - 44;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: pose.width,
    height: BLOCKS_CELL_HEIGHT,
    radius: metrics.cellRadius,
    stroke: BLOCKS_UNIT_HALF_STROKE,
    top: cardTop,
  });
  const cardBounds = createBlocksBounds({
    left: pose.x + BLOCKS_UNIT_HALF_STROKE + inset,
    top: cardTop + BLOCKS_UNIT_HALF_STROKE,
    right: pose.x + pose.width - BLOCKS_UNIT_HALF_STROKE - inset,
    bottom: cardTop + BLOCKS_CELL_HEIGHT - BLOCKS_UNIT_HALF_STROKE,
  });
  return getIntersectedStockBounds(cardBounds, STOCK_TEXT_CANVAS);
}

function _getLocalFrameExcess(
  slot: WrappedTextSlot,
  pose: Readonly<BlocksCellPose>,
  metrics: BlocksThemeMetrics,
): { left: number; top: number; right: number; bottom: number } {
  const frameSlot: WrappedTextSlot = {
    ...slot,
    x: pose.x + 10,
    y: slot.slotId.endsWith(".fieldLabel") ? pose.y - 30 : pose.y + 25,
    width: pose.width - 20,
  };
  const frameBounds = getBlocksCellPoseLabelBounds(frameSlot, pose, metrics);
  const bands = getBlocksVerticalBands(frameSlot);
  if (bands.length === 0) {
    return { left: 0, top: 0, right: 0, bottom: 0 };
  }
  const box = getBlocksBandsEnvelope(bands);
  return {
    left: Math.max(0, frameBounds.x - box.xMin),
    top: Math.max(0, frameBounds.y - box.yMin),
    right: Math.max(0, box.xMax - (frameBounds.x + frameBounds.width)),
    bottom: Math.max(0, box.yMax - (frameBounds.y + frameBounds.height)),
  };
}

function _getDistinctPoses(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  blockIndex: number,
  fieldIndex: number,
): BlocksCellPose[] {
  const seen = new Set<string>();
  return SAMPLE_FRAMES.flatMap((frame) => {
    const pose = getBlocksCellPoseFromTheme(
      input,
      theme,
      blockIndex,
      fieldIndex,
      frame,
    );
    const key = `${pose.x}:${pose.y}:${pose.width}`;
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}

function _applyWorstExcess(
  settledBounds: StockTextRectangle,
  box: BlocksLineBand,
  worst: { left: number; top: number; right: number; bottom: number },
): StockTextRectangle {
  const rightEdge = settledBounds.x + settledBounds.width;
  const bottomEdge = settledBounds.y + settledBounds.height;
  return createBlocksBounds({
    left:
      worst.left > 0
        ? Math.max(settledBounds.x, box.xMin + worst.left)
        : settledBounds.x,
    top:
      worst.top > 0
        ? Math.max(settledBounds.y, box.yMin + worst.top)
        : settledBounds.y,
    right:
      worst.right > 0 ? Math.min(rightEdge, box.xMax - worst.right) : rightEdge,
    bottom:
      worst.bottom > 0
        ? Math.min(bottomEdge, box.yMax - worst.bottom)
        : bottomEdge,
  });
}

function _getBoundedCellSlot(
  baseSlot: WrappedTextSlot,
  settledPose: Readonly<BlocksCellPose>,
  poses: readonly BlocksCellPose[],
  metrics: BlocksThemeMetrics,
): WrappedTextSlot {
  const settledBounds = getBlocksCellPoseLabelBounds(
    baseSlot,
    settledPose,
    metrics,
  );
  const settledBands = getBlocksVerticalBands(baseSlot);
  if (settledBands.length === 0) {
    return { ...baseSlot, availableBounds: settledBounds };
  }
  const worst = poses.reduce(
    (current, pose) => {
      const excess = _getLocalFrameExcess(baseSlot, pose, metrics);
      return {
        left: Math.max(current.left, excess.left),
        top: Math.max(current.top, excess.top),
        right: Math.max(current.right, excess.right),
        bottom: Math.max(current.bottom, excess.bottom),
      };
    },
    { left: 0, top: 0, right: 0, bottom: 0 },
  );
  return {
    ...baseSlot,
    availableBounds: _applyWorstExcess(
      settledBounds,
      getBlocksBandsEnvelope(settledBands),
      worst,
    ),
  };
}

function _createRawCellPair(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  settledPose: Readonly<BlocksCellPose>,
  blockIndex: number,
  fieldIndex: number,
): [WrappedTextSlot, WrappedTextSlot] {
  return [
    getStockLabelSlot(
      theme,
      BLOCKS_ITEM,
      ["cells", blockIndex, fieldIndex, "fieldLabel"],
      input.fields[fieldIndex].label,
      settledPose.x + 10,
      settledPose.y - 30,
      settledPose.width - 20,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      BLOCKS_ITEM,
      ["cells", blockIndex, fieldIndex, "value"],
      _getCellText(input, blockIndex, fieldIndex),
      settledPose.x + 10,
      settledPose.y + 25,
      settledPose.width - 20,
      12,
      3,
    ),
  ];
}

function _getCellDiagnostic(
  theme: ResolvedVideoTheme,
  blockIndex: number,
  fieldIndex: number,
): ReturnType<typeof getBlocksSlotDiagnostic> {
  const prefix = `cells.${blockIndex}.${fieldIndex}`;
  return getBlocksSlotDiagnostic({
    theme,
    boxNeighbor: createBlocksNeighbor(`${prefix}.frame`, "sketch.box"),
    motionNeighbor: createBlocksNeighbor(
      `${prefix}.slide`,
      "motion.travel.easing",
    ),
  });
}

function _createCellPair(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: BlocksThemeMetrics,
  blockIndex: number,
  fieldIndex: number,
): TextSlot[] {
  const poses = _getDistinctPoses(input, theme, blockIndex, fieldIndex);
  const settled = getBlocksCellPoseFromTheme(
    input,
    theme,
    blockIndex,
    fieldIndex,
    179,
  );
  const [fieldBase, valueBase] = _createRawCellPair(
    input,
    theme,
    settled,
    blockIndex,
    fieldIndex,
  );
  const diagnostic = _getCellDiagnostic(theme, blockIndex, fieldIndex);
  const fieldSlot = {
    ..._getBoundedCellSlot(fieldBase, settled, poses, metrics),
    ...diagnostic,
  };
  const valueSlot = {
    ..._getBoundedCellSlot(valueBase, settled, poses, metrics),
    ...diagnostic,
  };
  return [
    ...withStockTextClearance(
      [fieldSlot, valueSlot],
      [
        { slotId: fieldSlot.slotId, below: [valueSlot.slotId] },
        { slotId: valueSlot.slotId, above: [fieldSlot.slotId] },
      ],
    ),
  ];
}

/**
 * Declares every block/field transfer cell's field label and value slots for
 * `getRepeatingBlocksToTableTextSlots`.
 */
export function getBlocksCellSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: BlocksThemeMetrics,
): TextSlot[] {
  return input.blocks.flatMap((_block, blockIndex) => {
    return input.fields.flatMap((_field, fieldIndex) => {
      return _createCellPair(input, theme, metrics, blockIndex, fieldIndex);
    });
  });
}
