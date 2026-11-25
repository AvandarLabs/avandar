import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createRefreshNeighbor,
  getRefreshSlotDiagnostic,
  getRefreshStrokeHalf,
  getRefreshWriteCount,
  PENCIL_BOUNDS,
  ROW_HEIGHT,
  ROW_Y_BASE,
  ROW_Y_STEP,
  SOURCE_REFRESH_ITEM,
} from "../SourceRefreshTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StatePreservingSourceRefresh.schema";

type CaptionOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getLastRowBottom(recordCount: number): number {
  return (
    ROW_Y_BASE + (recordCount - 1) * ROW_Y_STEP + ROW_HEIGHT + BOX_HALF_STROKE
  );
}

function _overlapsPencil(
  slot: WrappedTextSlot,
  strokeHalf: number,
  showWriteCount: boolean,
): boolean {
  return (
    showWriteCount &&
    getStockSlotLineBounds(slot).some((line) => {
      return (
        line.xMax > PENCIL_BOUNDS.xMin - strokeHalf &&
        line.xMin < PENCIL_BOUNDS.xMax + strokeHalf
      );
    })
  );
}

function _buildContextSlot({
  input,
  theme,
}: Readonly<CaptionOptions>): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    SOURCE_REFRESH_ITEM,
    ["copy", "context"],
    input.copy.context,
    50,
    580,
    850,
    14,
    1,
  );
  const lastRowBottom = _getLastRowBottom(input.records.length);
  const strokeHalf = getRefreshStrokeHalf(theme);
  const overlapsPencil = _overlapsPencil(
    base,
    strokeHalf,
    input.showWriteCount,
  );
  const top = overlapsPencil
    ? Math.max(lastRowBottom, PENCIL_BOUNDS.yMax + strokeHalf)
    : lastRowBottom;
  const lastRow = `records.${input.records.length - 1}.row`;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getRefreshSlotDiagnostic({
      theme,
      boxNeighbor: createRefreshNeighbor(lastRow, "sketch.box"),
      shapeNeighbor: overlapsPencil
        ? createRefreshNeighbor("writeCount.icon", "sketch.shape")
        : undefined,
    }),
  };
}

function _buildTopSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<{
    fieldPath: readonly [string, string];
    text: string;
    x: number;
    y: number;
    width: number;
    maxLines: number;
  }>,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    SOURCE_REFRESH_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    14,
    spec.maxLines,
  );
  const row0Top = ROW_Y_BASE - BOX_HALF_STROKE;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, row0Top - STOCK_TEXT_CANVAS.y),
    },
    ...getRefreshSlotDiagnostic({
      theme,
      boxNeighbor: createRefreshNeighbor("records.0.row", "sketch.box"),
    }),
  };
}

/** Declares the optional write-count slot when `showWriteCount` is on. */
export function buildSourceRefreshWriteCountSlot({
  input,
  theme,
}: Readonly<CaptionOptions>): WrappedTextSlot {
  const writes = getRefreshWriteCount(input);
  const strokeHalf = getRefreshStrokeHalf(theme);
  const left = Math.max(STOCK_TEXT_CANVAS.x, PENCIL_BOUNDS.xMax + strokeHalf);
  const top = _getLastRowBottom(input.records.length);
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SOURCE_REFRESH_ITEM,
      [],
      String(writes),
      755,
      566,
      145,
      16,
      1,
    ),
    slotId: "writeCount",
    envelopeTexts: writes === 0 ? undefined : ["0"],
  };
  const lastIndex = input.records.length - 1;
  return {
    ...base,
    availableBounds: {
      x: left,
      y: top,
      width: Math.max(0.01, STOCK_TEXT_CANVAS.width - left),
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getRefreshSlotDiagnostic({
      theme,
      boxNeighbor: createRefreshNeighbor(
        `records.${lastIndex}.row`,
        "sketch.box",
      ),
      shapeNeighbor: createRefreshNeighbor("writeCount.icon", "sketch.shape"),
    }),
  };
}

/**
 * Declares `copy.context`, `copy.before`, `copy.after`, `labels.derived`, and
 * `labels.human` for `getSourceRefreshTextSlots`.
 */
export function getSourceRefreshCaptionSlots({
  input,
  theme,
}: Readonly<CaptionOptions>): WrappedTextSlot[] {
  return [
    _buildContextSlot({ input, theme }),
    _buildTopSlot(theme, {
      fieldPath: ["copy", "before"],
      text: input.copy.before,
      x: 50,
      y: 30,
      width: 850,
      maxLines: 1,
    }),
    _buildTopSlot(theme, {
      fieldPath: ["copy", "after"],
      text: input.copy.after,
      x: 50,
      y: 30,
      width: 850,
      maxLines: 1,
    }),
    _buildTopSlot(theme, {
      fieldPath: ["labels", "derived"],
      text: input.labels.derived,
      x: 220,
      y: 58,
      width: 350,
      maxLines: 3,
    }),
    _buildTopSlot(theme, {
      fieldPath: ["labels", "human"],
      text: input.labels.human,
      x: 610,
      y: 58,
      width: 290,
      maxLines: 3,
    }),
  ];
}
