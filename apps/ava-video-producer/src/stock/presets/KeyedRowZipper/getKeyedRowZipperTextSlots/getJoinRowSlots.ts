import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createJoinNeighbor,
  getJoinSlotDiagnostic,
  KEY_CELL_HEIGHT,
  KEY_CELL_WIDTH,
  KEYED_ROW_ZIPPER_ITEM,
  ROW_RESULT_HEIGHT,
  ROW_WIDTH,
  type JoinRowPose,
} from "../KeyedRowZipperTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../KeyedRowZipper.schema";

function _intersectBounds(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): StockTextRectangle {
  const left = Math.max(first.x, second.x);
  const top = Math.max(first.y, second.y);
  const right = Math.min(first.x + first.width, second.x + second.width);
  const bottom = Math.min(first.y + first.height, second.y + second.height);
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getRowCornerInset(
  slot: TextSlot,
  pose: Readonly<JoinRowPose>,
  theme: ResolvedVideoTheme,
): number {
  const radius = theme.semantic.corner.chip * theme.semantic.corner.scale;
  const startInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: ROW_WIDTH,
    height: ROW_RESULT_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: pose.targetY,
  });
  if (pose.targetHeight === ROW_RESULT_HEIGHT) {
    return startInset;
  }
  const endInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: ROW_WIDTH,
    height: pose.targetHeight,
    radius,
    stroke: BOX_HALF_STROKE,
    top: pose.targetY,
  });
  return Math.max(startInset, endInset);
}

function _getRowCanvasBounds(pose: Readonly<JoinRowPose>): StockTextRectangle {
  const minDx = Math.min(0, pose.sourceX - pose.targetX);
  const maxDx = Math.max(0, pose.sourceX - pose.targetX);
  const minDy = Math.min(0, pose.sourceY - pose.targetY);
  const maxDy = Math.max(0, pose.sourceY - pose.targetY);
  const left = Math.max(STOCK_TEXT_CANVAS.x, -minDx);
  const top = Math.max(STOCK_TEXT_CANVAS.y, -minDy);
  const right = Math.min(
    STOCK_TEXT_CANVAS.width,
    STOCK_TEXT_CANVAS.width - maxDx,
  );
  const bottom = Math.min(
    STOCK_TEXT_CANVAS.height,
    STOCK_TEXT_CANVAS.height - maxDy,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildKeySlot(
  pose: Readonly<JoinRowPose>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const sideKey = `${pose.side}Rows`;
  const keyLeft = pose.side === "left" ? pose.targetX + 260 : pose.targetX;
  const base = getLiteralDataTextSlot({
    theme,
    item: KEYED_ROW_ZIPPER_ITEM,
    slotId: `${sideKey}.${pose.index}.key`,
    fieldPath: [sideKey, pose.index, "key"],
    text: pose.row.key,
    x: keyLeft + 12,
    y: pose.targetY + 14,
    width: KEY_CELL_WIDTH - 12,
  });
  const rowInset = _getRowCornerInset(base, pose, theme);
  const left =
    pose.side === "right" ? pose.targetX + BOX_HALF_STROKE + rowInset : keyLeft;
  const right =
    pose.side === "left"
      ? pose.targetX + ROW_WIDTH - BOX_HALF_STROKE - rowInset
      : keyLeft + KEY_CELL_WIDTH;
  const localBounds: StockTextRectangle = {
    x: left,
    y: pose.targetY + BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, KEY_CELL_HEIGHT - BOX_HALF_STROKE),
  };
  return {
    ...base,
    availableBounds: _intersectBounds(localBounds, _getRowCanvasBounds(pose)),
    ...getJoinSlotDiagnostic({
      theme,
      boxNeighbor: createJoinNeighbor(
        `${sideKey}.${pose.index}.surface`,
        "sketch.box",
      ),
      includeTravel: true,
    }),
  };
}

function _getValueLocalBounds(
  base: SingleLineTextSlot,
  pose: Readonly<JoinRowPose>,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const rowInset = _getRowCornerInset(base, pose, theme);
  const keyLeft = pose.side === "left" ? pose.targetX + 260 : pose.targetX;
  const paint = getStockTextPaint(base);
  const overlapsKeyCell = Boolean(
    paint && paint.xMax > keyLeft && paint.xMin < keyLeft + KEY_CELL_WIDTH,
  );
  const left = pose.targetX + BOX_HALF_STROKE + rowInset;
  const right = pose.targetX + ROW_WIDTH - BOX_HALF_STROKE - rowInset;
  const top = overlapsKeyCell
    ? pose.targetY + KEY_CELL_HEIGHT
    : pose.targetY + BOX_HALF_STROKE;
  const bottom = pose.targetY + pose.targetHeight - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildValueSlot(
  pose: Readonly<JoinRowPose>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const sideKey = `${pose.side}Rows`;
  const base = getLiteralDataTextSlot({
    theme,
    item: KEYED_ROW_ZIPPER_ITEM,
    slotId: `${sideKey}.${pose.index}.value`,
    fieldPath: [sideKey, pose.index, "value"],
    text: pose.row.value,
    x: pose.targetX + 12,
    y: pose.targetY + (pose.isContext ? 33 : 43),
    width: ROW_WIDTH - 12,
  });
  return {
    ...base,
    availableBounds: _intersectBounds(
      _getValueLocalBounds(base, pose, theme),
      _getRowCanvasBounds(pose),
    ),
    ...getJoinSlotDiagnostic({
      theme,
      boxNeighbor: createJoinNeighbor(
        `${sideKey}.${pose.index}.surface`,
        "sketch.box",
      ),
      includeTravel: true,
    }),
  };
}

function _getMissingPartnerBounds(
  base: WrappedTextSlot,
  targetY: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: ROW_WIDTH,
    height: ROW_RESULT_HEIGHT,
    radius: theme.semantic.corner.chip * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: targetY,
  });
  const left = 480 + BOX_HALF_STROKE + inset;
  const right = 480 + ROW_WIDTH - BOX_HALF_STROKE - inset;
  return {
    x: left,
    y: targetY + BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, ROW_RESULT_HEIGHT - 2 * BOX_HALF_STROKE),
  };
}

function _buildMissingPartnerSlot(
  input: Readonly<Input>,
  pose: Readonly<JoinRowPose>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (pose.side !== "left" || pose.isContext || pose.hasPartner) {
    return [];
  }
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      KEYED_ROW_ZIPPER_ITEM,
      ["labels", "missing"],
      input.labels.missing,
      492,
      pose.targetY + 34,
      390,
      14,
      2,
    ),
    slotId: `leftRows.${pose.index}.missingPartner`,
  };
  return [
    {
      ...base,
      availableBounds: _getMissingPartnerBounds(base, pose.targetY, theme),
      ...getJoinSlotDiagnostic({
        theme,
        boxNeighbor: createJoinNeighbor(
          `leftRows.${pose.index}.missingPartnerBox`,
          "sketch.box",
        ),
      }),
    },
  ];
}

/**
 * Declares facing keys, literal row values, and left-join missing-partner
 * slots for `getKeyedRowZipperTextSlots`.
 */
export function getJoinRowSlots(
  input: Readonly<Input>,
  poses: readonly JoinRowPose[],
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return poses.flatMap((pose) => {
    return [
      _buildKeySlot(pose, theme),
      _buildValueSlot(pose, theme),
      ..._buildMissingPartnerSlot(input, pose, theme),
    ];
  });
}
