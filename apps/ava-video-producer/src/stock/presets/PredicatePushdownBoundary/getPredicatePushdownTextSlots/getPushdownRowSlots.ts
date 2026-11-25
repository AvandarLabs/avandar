import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createPushdownNeighbor,
  getMatchingPushdownRows,
  getPushdownSlotDiagnostic,
  PUSHDOWN_ITEM,
  ROW_CARD_HEIGHT,
  ROW_CARD_WIDTH,
  ROW_FIRST_Y,
  SOURCE_ROW_X,
  TRANSFER_ROW_X,
  type PushdownThemeMetrics,
} from "../PredicatePushdownBoundaryTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PredicatePushdownBoundary.schema";

type RowSlotSpec = Readonly<{
  slotPrefix: string;
  sourceIndex: number;
  row: Input["rows"][number];
  settledX: number;
  settledY: number;
  minDeltaX: number;
  maxDeltaX: number;
  minDeltaY: number;
  maxDeltaY: number;
  isRejected: boolean;
  isMoving: boolean;
}>;

function _getRowCanvasBounds(spec: RowSlotSpec): StockTextRectangle {
  const left = Math.max(STOCK_TEXT_CANVAS.x, -spec.minDeltaX);
  const top = Math.max(STOCK_TEXT_CANVAS.y, -spec.minDeltaY);
  const right = Math.min(
    STOCK_TEXT_CANVAS.width,
    STOCK_TEXT_CANVAS.width - spec.maxDeltaX,
  );
  const bottom = Math.min(
    STOCK_TEXT_CANVAS.height,
    STOCK_TEXT_CANVAS.height - spec.maxDeltaY,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getRowCardBounds(
  slot: TextSlot,
  spec: RowSlotSpec,
  metrics: PushdownThemeMetrics,
): StockTextRectangle {
  const boxTop = spec.settledY - 18;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: ROW_CARD_WIDTH,
    height: ROW_CARD_HEIGHT,
    radius: metrics.rowRadius,
    stroke: metrics.rowHalf,
    top: boxTop,
  });
  const left = spec.settledX - 8 + metrics.rowHalf + inset;
  const cardRight =
    spec.settledX - 8 + ROW_CARD_WIDTH - metrics.rowHalf - inset;
  const right = spec.isRejected
    ? Math.min(cardRight, 420 - metrics.gateHalf)
    : cardRight;
  const local: StockTextRectangle = {
    x: left,
    y: boxTop + metrics.rowHalf,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, ROW_CARD_HEIGHT - 2 * metrics.rowHalf),
  };
  return getIntersectedStockBounds(local, _getRowCanvasBounds(spec));
}

function _buildRowBases(
  spec: RowSlotSpec,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): [SingleLineTextSlot, WrappedTextSlot] {
  const idBase = getLiteralDataTextSlot({
    theme,
    item: PUSHDOWN_ITEM,
    slotId: `${spec.slotPrefix}.id`,
    fieldPath: ["rows", spec.sourceIndex, "id"],
    text: spec.row.id,
    x: spec.settledX,
    y: spec.settledY - 5,
    width: Math.max(0.01, ROW_CARD_WIDTH - 8 - metrics.rowHalf),
  });
  const valueBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PUSHDOWN_ITEM,
      ["rows", spec.sourceIndex, "value"],
      String(spec.row.value),
      spec.settledX,
      spec.settledY + 10,
      316,
      12,
      1,
    ),
    slotId: `${spec.slotPrefix}.value`,
  };
  return [idBase, valueBase];
}

function _buildSingleRowSlots(
  spec: RowSlotSpec,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): TextSlot[] {
  const diagnostic = getPushdownSlotDiagnostic({
    theme,
    boxNeighbor: createPushdownNeighbor(
      `${spec.slotPrefix}.card`,
      "sketch.box",
    ),
    shapeNeighbor: spec.isRejected
      ? createPushdownNeighbor(`${spec.slotPrefix}.gate`, "sketch.shape")
      : undefined,
    motionNeighbor:
      spec.isMoving || spec.isRejected
        ? createPushdownNeighbor(
            `${spec.slotPrefix}.travel`,
            "motion.travel.easing",
          )
        : undefined,
  });
  return _buildRowBases(spec, theme, metrics).map((slot) => {
    return {
      ...slot,
      availableBounds: _getRowCardBounds(slot, spec, metrics),
      ...diagnostic,
    };
  });
}

function _buildRowSpecs(input: Readonly<Input>): RowSlotSpec[] {
  const matches = getMatchingPushdownRows(input);
  const matchedSet = new Set(matches);
  const sourceSpecs: RowSlotSpec[] = input.rows.map((row, sourceIndex) => {
    return {
      slotPrefix: `sourceRows.${sourceIndex}`,
      sourceIndex,
      row,
      settledX: SOURCE_ROW_X,
      settledY: ROW_FIRST_Y + sourceIndex * ROW_CARD_HEIGHT,
      minDeltaX: 0,
      maxDeltaX: 0,
      minDeltaY: 0,
      maxDeltaY: 0,
      isRejected: !matchedSet.has(row),
      isMoving: false,
    };
  });
  const transferSpecs: RowSlotSpec[] = matches.map((row, matchIndex) => {
    const sourceIndex = input.rows.indexOf(row);
    const settledY = ROW_FIRST_Y + matchIndex * ROW_CARD_HEIGHT;
    const startY = ROW_FIRST_Y + sourceIndex * ROW_CARD_HEIGHT;
    return {
      slotPrefix: `transferRows.${matchIndex}`,
      sourceIndex,
      row,
      settledX: TRANSFER_ROW_X,
      settledY,
      minDeltaX: SOURCE_ROW_X - TRANSFER_ROW_X,
      maxDeltaX: 0,
      minDeltaY: 0,
      maxDeltaY: Math.max(0, startY - settledY),
      isRejected: false,
      isMoving: true,
    };
  });
  return [...sourceSpecs, ...transferSpecs];
}

/**
 * Declares stationary source rows and travelling matching-copy rows for
 * `getPredicatePushdownTextSlots`.
 */
export function getPushdownRowSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): TextSlot[] {
  return _buildRowSpecs(input).flatMap((spec) => {
    return _buildSingleRowSlots(spec, theme, metrics);
  });
}
