import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for PDF Grid Reconstruction slots and neighbors. */
export const PDF_GRID_ITEM = "pdf-grid-reconstruction";
/** The cue the result columns start to unfold beside the page on. */
export const RESULT_CUE = 106;
/** The cue every result column has settled on. */
export const SETTLED_CUE = 139;
/** Left origin of the retained source grid. */
export const SOURCE_GRID_X = 52;
/** Settled left origin of the reconstructed result grid. */
export const RESULT_GRID_X = 508;
/** Total authored width of both the source and result grids. */
export const GRID_TOTAL_WIDTH = 400;
/** Top coordinate of column header boxes. */
export const HEADER_BOX_Y = 210;
/** Height of column header boxes. */
export const HEADER_BOX_HEIGHT = 80;
/** Alphabetic baseline y of column header text. */
export const HEADER_TEXT_Y = 222;
/** Top coordinate of the first data row. */
export const CELL_START_Y = 290;
/** Height of every data cell box. */
export const CELL_HEIGHT = 64;
/** Horizontal text inset inside header and data cells. */
export const CELL_TEXT_INSET_X = 8;
/** Settled first-line alphabetic baseline offset inside each data cell. */
export const CELL_TEXT_BASELINE_OFFSET = 17;
/** Vertical baseline step between wrapped literal lines inside a cell. */
export const CELL_LINE_STEP = 16;
/** Maximum downward entrance offset applied to registering source cells. */
export const SOURCE_CELL_ENTRANCE_SHIFT_Y = 8;
/** Outer top edge of the source page rectangle (192 - 0.5). */
export const SOURCE_PAGE_TOP_OUTER = 191.5;
/** Outer top edge of the result column header rectangles (210 - 0.5). */
export const RESULT_HEADER_TOP_OUTER = 209.5;
/** Half of the default 1 px SVG stroke on grid boxes. */
export const CELL_HALF_STROKE = 0.5;
/** Inset on all four sides of `TaggedGridEvidence` dashed outlines. */
export const TAGGED_OUTLINE_INSET = 4;

type SettledColumnOptions = {
  isResult: boolean;
  columnIndex: number;
  columnWidth: number;
};

type CellBoundsOptions = {
  cellX: number;
  cellY: number;
  columnWidth: number;
  isResult: boolean;
  isTagged: boolean;
};

type UncertifiedStaggerOptions = {
  theme: ResolvedVideoTheme;
  columnCount: number;
  neighbors: readonly TextSlotIdentity[];
};

type UncertifiedDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Returns one column's authored width for `PdfGridReconstruction` layouts. */
export function getPdfGridColumnWidth(columnCount: number): number {
  return GRID_TOTAL_WIDTH / columnCount;
}

/** Returns the settled left x of one source or result grid column. */
export function getPdfGridSettledColumnX({
  isResult,
  columnIndex,
  columnWidth,
}: Readonly<SettledColumnOptions>): number {
  return (isResult ? RESULT_GRID_X : SOURCE_GRID_X) + columnIndex * columnWidth;
}

/** Returns the 1 px stroke-inset interior rectangle of a column header box. */
export function getPdfGridHeaderBounds(
  columnX: number,
  columnWidth: number,
): StockTextRectangle {
  return {
    x: columnX + CELL_HALF_STROKE,
    y: HEADER_BOX_Y + CELL_HALF_STROKE,
    width: columnWidth - CELL_HALF_STROKE * 2,
    height: HEADER_BOX_HEIGHT - CELL_HALF_STROKE * 2,
  };
}

/**
 * Returns the stroke-inset interior of one literal cell, reserving the 4 px
 * dashed tagged outline and 8 px vertical entrance shift on source cells.
 */
export function getPdfGridCellBounds({
  cellX,
  cellY,
  columnWidth,
  isResult,
  isTagged,
}: Readonly<CellBoundsOptions>): StockTextRectangle {
  const inset = !isResult && isTagged ? TAGGED_OUTLINE_INSET : 0;
  const edge = inset + CELL_HALF_STROKE;
  const verticalReserve = isResult ? 0 : SOURCE_CELL_ENTRANCE_SHIFT_Y;
  return {
    x: cellX + edge,
    y: cellY + edge,
    width: columnWidth - edge * 2,
    height: CELL_HEIGHT - edge * 2 - verticalReserve,
  };
}

/** Creates a canonical non-text neighbor identity for PDF grid diagnostics. */
export function createPdfGridNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PDF_GRID_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns a `scale-arrive` diagnostic when list stagger pushes the last result
 * column's departure to or past `SETTLED_CUE`, collapsing its travel duration.
 */
export function getPdfGridUncertifiedStagger({
  theme,
  columnCount,
  neighbors,
}: Readonly<UncertifiedStaggerOptions>): UncertifiedDiagnostic | undefined {
  const motion = theme.semantic.motion;
  const scales = createVideoMotionScalesFromTokens(motion);
  const lastLeaveAt =
    RESULT_CUE + (columnCount - 1) * scales.scaleStagger(motion.stagger.list);
  if (lastLeaveAt < SETTLED_CUE) {
    return undefined;
  }
  const field =
    motion.staggerScale !== 1
      ? "motion.staggerScale"
      : motion.tempo !== 1
        ? "motion.tempo"
        : "motion.stagger.list";
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField: field,
    unsupportedNeighbors: neighbors,
  };
}
