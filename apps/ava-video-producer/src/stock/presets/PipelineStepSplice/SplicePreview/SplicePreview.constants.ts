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
