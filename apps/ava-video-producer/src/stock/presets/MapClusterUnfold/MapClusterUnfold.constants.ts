/** The plotted rectangle drawn by `MapClusterUnfold` and used for text fit. */
export const MAP_PLOT = {
  /** Left edge of the plotted map in canvas pixels. */
  x: 48,
  /** Top edge of the plotted map in canvas pixels. */
  y: 140,
  /** Width of the plotted map in canvas pixels. */
  width: 480,
  /** Height of the plotted map in canvas pixels. */
  height: 360,
} as const;

/** The ring drawn by `LocationBadge` and measured by `LocationBadgeValue`. */
export const LOCATION_BADGE_RADIUS = 14;
