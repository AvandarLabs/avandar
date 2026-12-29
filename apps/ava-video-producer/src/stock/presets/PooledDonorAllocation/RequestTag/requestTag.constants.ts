/**
 * The tag that stands for one request, and the box its number is held to. The
 * tag hangs from the middle of a credit at 0, 0. The number stands on y 17,
 * and the tag ends at its depth.
 * `useRequestTag` picks the variant for the theme's font.
 */
export const REQUEST_TAGS = {
  /** In a font without measured letters the notch ends on the baseline. */
  legacy: {
    path: "M-7 8 H7 V20 L0 17 L-7 20 Z",
    numberBounds: { x: -7, y: 8, width: 14, height: 9 },
    depth: 20,
  },
  /**
   * In a font with measured letters the notch ends one unit lower, so that it
   * stays clear of the ink of the number while a credit moves.
   */
  curated: {
    path: "M-7 8 H7 V21 L0 18 L-7 21 Z",
    numberBounds: { x: -7, y: 8, width: 14, height: 10 },
    depth: 21,
  },
} as const;

/** The sign of a credit that may go to any request, where a tag would hang. */
export const FLEXIBLE_SIGN = "M0 9 L4 13 L0 17 L-4 13 Z";

/** The middle of a tag, from the middle of the credit it hangs from. */
export const TAG_MIDDLE = 14;
