/** Saved page box measured from the centerlines of its outline. */
export const SAVED_PAGE_BOUNDS = {
  /** Left edge of the saved page in canvas pixels. */
  x: 52,
  /** Top edge of the saved page in canvas pixels. */
  y: 180,
  /** Width of the saved page in canvas pixels. */
  width: 300,
  /** Height of the saved page in canvas pixels. */
  height: 200,
} as const;

/** Current page positions at the start and end of its entrance. */
export const CURRENT_PAGE_ORIGINS = {
  /** Top-left corner of the current page when its entrance starts. */
  entering: { x: 608, y: 196 },
  /** Top-left corner of the current page once its entrance settles. */
  settled: { x: 508, y: 180 },
} as const;
