import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getGridLiteralCellLines } from "../getGridLiteralCellLines";
import {
  CELL_HALF_STROKE,
  CELL_HEIGHT,
  CELL_LINE_STEP,
  CELL_START_Y,
  CELL_TEXT_BASELINE_OFFSET,
  CELL_TEXT_INSET_X,
  getPdfGridCellBounds,
  getPdfGridColumnWidth,
  getPdfGridHeaderBounds,
  getPdfGridSettledColumnX,
  HEADER_TEXT_Y,
  PDF_GRID_ITEM,
  SOURCE_CELL_ENTRANCE_SHIFT_Y,
} from "../PdfGridTextGeometry";
import {
  getPdfGridCellDiagnostic,
  getPdfGridHeaderDiagnostic,
  type PdfGridDiagnostic,
} from "./getPdfGridRegionDiagnostics";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PdfGridReconstruction.schema";

const SOURCE_PAGE_X = 40;
const SOURCE_PAGE_Y = 192;
const SOURCE_PAGE_WIDTH = 424;
const SOURCE_PAGE_HEIGHT = 372;

type RegionSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  isResult: boolean;
};

type HeaderSlotOptions = RegionSlotsOptions & {
  label: string;
  columnIndex: number;
  columnWidth: number;
  sourcePageCorner: number;
};

type CellSlotsOptions = RegionSlotsOptions & {
  rowIndex: number;
  columnIndex: number;
  columnWidth: number;
  sourcePageCorner: number;
  value: string;
};

function _intersectSourcePageCorner(
  slot: TextSlot,
  bounds: StockTextRectangle,
  cornerRadius: number,
  verticalShiftY: number,
): StockTextRectangle {
  const settledInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: SOURCE_PAGE_WIDTH,
    height: SOURCE_PAGE_HEIGHT,
    radius: cornerRadius,
    stroke: CELL_HALF_STROKE,
    top: SOURCE_PAGE_Y,
  });
  const shiftedInset =
    verticalShiftY > 0
      ? getRoundedRectInsetFromTextSlot({
          slot: { ...slot, y: slot.y + verticalShiftY },
          width: SOURCE_PAGE_WIDTH,
          height: SOURCE_PAGE_HEIGHT,
          radius: cornerRadius,
          stroke: CELL_HALF_STROKE,
          top: SOURCE_PAGE_Y,
        })
      : 0;
  const inset = Math.max(settledInset, shiftedInset);
  const left = Math.max(bounds.x, SOURCE_PAGE_X + CELL_HALF_STROKE + inset);
  const right = Math.min(
    bounds.x + bounds.width,
    SOURCE_PAGE_X + SOURCE_PAGE_WIDTH - CELL_HALF_STROKE - inset,
  );
  return { ...bounds, x: left, width: Math.max(0.01, right - left) };
}

function _withCellLineClearance(
  slots: readonly SingleLineTextSlot[],
): readonly TextSlot[] {
  if (slots.length <= 1) {
    return slots;
  }
  const relations: StockTextNeighbors[] = slots.map((slot, lineIndex) => {
    return {
      slotId: slot.slotId,
      ...(lineIndex > 0 ? { above: [slots[lineIndex - 1].slotId] } : {}),
      ...(lineIndex < slots.length - 1
        ? { below: [slots[lineIndex + 1].slotId] }
        : {}),
    };
  });
  return withStockTextClearance(slots, relations);
}

function _buildHeaderSlot(options: HeaderSlotOptions): WrappedTextSlot {
  const { input, theme, isResult, label, columnIndex, columnWidth } = options;
  const region = isResult ? "result" : "source";
  const columnX = getPdfGridSettledColumnX({
    isResult,
    columnIndex,
    columnWidth,
  });
  const baseBounds = getPdfGridHeaderBounds(columnX, columnWidth);
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PDF_GRID_ITEM,
      ["grid", "columnLabels", columnIndex],
      label,
      columnX + CELL_TEXT_INSET_X,
      HEADER_TEXT_Y,
      columnWidth - CELL_TEXT_INSET_X * 2,
      12,
      4,
    ),
    slotId: `grid.${region}.columnLabels.${columnIndex}`,
    availableBounds: baseBounds,
  };
  const diagnostic = getPdfGridHeaderDiagnostic({
    input,
    theme,
    isResult,
    columnIndex,
  });
  return {
    ...baseSlot,
    availableBounds: isResult
      ? baseBounds
      : _intersectSourcePageCorner(
          baseSlot,
          baseBounds,
          options.sourcePageCorner,
          0,
        ),
    ...(diagnostic ?? {}),
  };
}

function _buildSingleCellLineSlot(options: {
  cell: CellSlotsOptions;
  cellX: number;
  cellY: number;
  baseBounds: StockTextRectangle;
  diagnostic: PdfGridDiagnostic | undefined;
  lineText: string;
  lineIndex: number;
}): SingleLineTextSlot {
  const { cell, cellX, cellY, baseBounds, diagnostic, lineText, lineIndex } =
    options;
  const region = cell.isResult ? "result" : "source";
  const baseSlot = getLiteralDataTextSlot({
    theme: cell.theme,
    item: PDF_GRID_ITEM,
    slotId: `grid.${region}.rows.${cell.rowIndex}.cells.${cell.columnIndex}.lines.${lineIndex}`,
    fieldPath: ["grid", "rows", cell.rowIndex, cell.columnIndex],
    text: lineText,
    x: cellX + CELL_TEXT_INSET_X,
    y: cellY + CELL_TEXT_BASELINE_OFFSET + lineIndex * CELL_LINE_STEP,
    width: cell.columnWidth - CELL_TEXT_INSET_X * 2,
    availableBounds: baseBounds,
  });
  return {
    ...baseSlot,
    availableBounds: cell.isResult
      ? baseBounds
      : _intersectSourcePageCorner(
          baseSlot,
          baseBounds,
          cell.sourcePageCorner,
          SOURCE_CELL_ENTRANCE_SHIFT_Y,
        ),
    ...(diagnostic ?? {}),
  };
}

function _buildCellLineSlots(cell: CellSlotsOptions): readonly TextSlot[] {
  const { input, theme, isResult, rowIndex, columnIndex, columnWidth } = cell;
  const cellX = getPdfGridSettledColumnX({
    isResult,
    columnIndex,
    columnWidth,
  });
  const cellY = CELL_START_Y + rowIndex * CELL_HEIGHT;
  const lines = getGridLiteralCellLines({
    value: cell.value,
    role: theme.semantic.text.graphic.data,
  });
  const baseBounds = getPdfGridCellBounds({
    cellX,
    cellY,
    columnWidth,
    isResult,
    isTagged: input.signal === "tagged-cells",
  });
  const diagnostic = getPdfGridCellDiagnostic({
    input,
    theme,
    isResult,
    rowIndex,
    columnIndex,
  });
  const slots = lines.map((lineText, lineIndex) => {
    return _buildSingleCellLineSlot({
      cell,
      cellX,
      cellY,
      baseBounds,
      diagnostic,
      lineText,
      lineIndex,
    });
  });
  return _withCellLineClearance(slots);
}

/**
 * Declares all column header and wrapped literal cell line slots for either
 * the source or reconstructed result region, called by `getPdfGridTextSlots`.
 */
export function getPdfGridRegionSlots(
  options: Readonly<RegionSlotsOptions>,
): readonly TextSlot[] {
  const { input, theme, isResult } = options;
  const columnWidth = getPdfGridColumnWidth(input.grid.columnLabels.length);
  const sourcePageCorner = makeVideoShapeScalesFromSemanticTokens(
    theme.semantic,
  ).corner(theme.semantic.corner.chip);
  const headerSlots = input.grid.columnLabels.map((label, columnIndex) => {
    return _buildHeaderSlot({
      input,
      theme,
      isResult,
      label,
      columnIndex,
      columnWidth,
      sourcePageCorner,
    });
  });
  const cellSlots = input.grid.rows.flatMap((row, rowIndex) => {
    return row.flatMap((value, columnIndex) => {
      return _buildCellLineSlots({
        input,
        theme,
        isResult,
        rowIndex,
        columnIndex,
        columnWidth,
        sourcePageCorner,
        value,
      });
    });
  });
  return [...headerSlots, ...cellSlots];
}
