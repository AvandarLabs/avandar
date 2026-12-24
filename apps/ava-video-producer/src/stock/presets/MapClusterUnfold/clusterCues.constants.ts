/** The frames on which the picture changes. No theme moves them. */
export const CLUSTER_CUES = {
  /** Points, their list and the total appear. */
  points: 12,
  /** The last point and its row have begun to appear. */
  lastPoint: 24,
  /** All of them stand. */
  stand: 44,
  /** The points set out for the middle of their group. */
  joining: 45,
  /** They have arrived: the heading and the counts of the groups appear. */
  together: 78,
  /** The points set out for home, and the counts are gone. */
  leaving: 104,
  /** Every point is back in its own place. */
  home: 137,
} as const;
