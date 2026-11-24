import type { Input } from "./CapabilityMatrix.schema";

type CellState = Input["capabilities"][number]["cells"][number]["state"];

/**
 * Shared authored text, panel, focus, and glyph centerline geometry for
 * `getMatrixTextSlots` and Capability Matrix painters.
 */
export const MatrixTextGeometry = {
  /** Fixed viewBox dimensions for CapabilityMatrix. */
  canvas: { width: 960, height: 600 },
  /** Table panel frame dimensions and unscaled corner radius. */
  panel: {
    x: 54,
    y: 176,
    width: 854,
    right: 908,
    rowHeight: 66,
    corner: 8,
    halfStroke: 0.5,
  },
  /** Option columns geometry and column-focus frame constants. */
  columns: {
    x: 302,
    width: 606,
    focusTopY: 94,
    focusCorner: 7,
  },
  /** Legend glyph centers and stride along the footer row. */
  legendLayout: {
    glyphStartX: 76,
    strideX: 218,
    states: ["included", "absent", "conditional", "unknown"] as const,
  },
  /**
   * Exact centerline horizontal bounds for each CapabilityGlyph path before
   * adding its round-cap/round-join half-stroke.
   */
  glyphBounds: {
    included: { left: -7, right: 8 },
    absent: { left: -7, right: 7 },
    conditional: { left: -8, right: 8 },
    // Cubic Bezier x-extrema of M-6 -5 C-6 -12 8 -12 7 -4 is 171970/24389.
    unknown: { left: -6, right: Math.ceil((171970 / 24389) * 64) / 64 },
  } satisfies Record<CellState, Readonly<{ left: number; right: number }>>,
  /** Centered matrix title above the option headings. */
  caption: { x: 480, y: 48, width: 840, fontSize: 24 as const, maxLines: 2 },
  /** Returns centered option heading placement for one column index. */
  column: (index: number, numOptions: number) => {
    const width = 606 / numOptions;
    return {
      x: 302 + width * index + width / 2,
      y: 108,
      width: width - 24,
      fontSize: 18 as const,
      maxLines: 3,
    };
  },
  /** Returns capability row label placement for one row index. */
  row: (index: number) => {
    return {
      x: 70,
      y: 176 + index * 66 + 19,
      width: 216,
      fontSize: 16 as const,
      maxLines: 3,
    };
  },
  /** Returns cell qualification note placement for one row and option index. */
  note: (rowIndex: number, optionIndex: number, numOptions: number) => {
    const width = 606 / numOptions;
    return {
      x: 302 + width * optionIndex + 48,
      y: 176 + rowIndex * 66 + 17,
      width: width - 64,
      fontSize: 14 as const,
      maxLines: 3,
    };
  },
  /** Returns legend label placement for one state index. */
  legend: (index: number) => {
    return {
      x: 94 + index * 218,
      y: 548,
      width: 180,
      fontSize: 14 as const,
      maxLines: 2,
    };
  },
} as const;
