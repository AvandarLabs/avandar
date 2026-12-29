/** Shared table coordinates for drawing and settled text boxes. */
export const EVOLUTION_TABLE = {
  /** Left edge of the table before the added column shifts it. */
  initialX: 190,
  /** Left edge of the table once the added column has made room. */
  settledX: 80,
  /** Width of the table's original columns. */
  originalWidth: 520,
  /** Width of the column the schema change adds. */
  addedWidth: 260,
  /** Top edge of the header row. */
  headerTop: 145,
  /** Height of the header row. */
  headerHeight: 65,
  /** Top edge of the first data row. */
  firstRowTop: 220,
  /** Vertical distance from one data row's top to the next. */
  rowPitch: 65,
  /** Height of each data row's box. */
  rowHeight: 60,
  /** Extra downward offset a later row starts from as it enters. */
  laterRowEntryOffset: 38,
  /** Horizontal offset of a later row's notch from the row's left edge. */
  laterNotchOffset: -8,
  /** Half a box stroke, which insets text boxes from stroke centerlines. */
  boxHalfStroke: 0.5,
} as const;
