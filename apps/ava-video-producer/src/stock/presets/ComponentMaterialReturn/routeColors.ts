/**
 * Fixed categorical swatch keys connect authored route captions to intact
 * components. Each key reads `color.categorical.<key>` from the theme.
 */
export const ROUTE_CATEGORY_KEYS = {
  /** Theme value for reuse. */
  reuse: 1,
  /** Theme value for repair. */
  repair: 2,
  /** Theme value for recycle. */
  recycle: 3,
  /** Theme value for residue. */
  residue: 5,
  /** Theme value for replacement. */
  replacement: 4,
} as const;
