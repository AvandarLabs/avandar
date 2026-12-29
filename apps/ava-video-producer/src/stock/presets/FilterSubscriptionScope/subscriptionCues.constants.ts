/** The frames on which each step of the filter starts and stands. */
export const SUBSCRIPTION_CUES = {
  /** The scene is fully there, whatever tempo the theme has. */
  openEnd: 28,
  /** The first view appears. */
  views: 13,
  /** Every view is fully there. */
  viewsEnd: 44,
  /** The filter sets out along the line. */
  pulse: 46,
  /** It reaches every view that listens, on one frame. */
  pulseEnd: 69,
  /** What is left of the pulse is gone. */
  pulseGone: 76,
  /** Rows, sum and count change together in every view that listens. */
  filter: 86,
  /** The rows that stay have closed up. */
  filterEnd: 91,
} as const;
