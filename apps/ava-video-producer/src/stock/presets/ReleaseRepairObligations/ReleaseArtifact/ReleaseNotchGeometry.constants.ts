/** Offsets from the notch origin to its left corners and right tip. */
export const RELEASE_NOTCH = {
  /** Vertical offset from the notch origin to each left corner. */
  halfHeight: 12,
  /** Horizontal offset from the notch origin to the right tip. */
  tipX: 16,
  /**
   * The right tip's offset under a curated data face, whose tabular digits
   * are wider than Arial's and need the deeper notch.
   */
  curatedTipX: 20,
} as const;
