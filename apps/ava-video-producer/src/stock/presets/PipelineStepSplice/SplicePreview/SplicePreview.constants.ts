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
 * The size of a value under a theme whose own size is too large for the panel.
 * The longest value of the widest letters fits in it, and in a font whose
 * letters are not measured there is room over them for accents.
 */
export const ROOMY_PREVIEW_VALUE_SIZE = 23.5;

/**
 * The largest theme size a value in a measured font keeps, so it stays under
 * its label. A value too long for a size up to this one is refused.
 */
export const LARGEST_MEASURED_VALUE_SIZE = 29;
