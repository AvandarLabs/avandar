/** Open preview bounds shared by its panel and the two fixed text lanes. */
export const PREVIEW_PANEL = {
  /** Left edge of the preview panel in canvas pixels. */
  left: 64,
  /** Top edge of the preview panel in canvas pixels. */
  top: 416,
  /** Width of the preview panel in canvas pixels. */
  width: 832,
  /** Height of the preview panel in canvas pixels. */
  height: 154,
  /** The panel's corner before the corner style scales it. */
  corner: 5,
} as const;

/** The one edge both preview values start at. */
export const PREVIEW_VALUE_X = 88;

/**
 * The largest a value is painted, so it stays under its label and inside the
 * panel. A measured font knows its letters. Others get room for accents.
 */
export const LARGEST_PREVIEW_VALUE = {
  /** The largest size in a font whose letters are measured. */
  measured: 29,
  /** The largest size in any other font. */
  estimated: 23.5,
} as const;
