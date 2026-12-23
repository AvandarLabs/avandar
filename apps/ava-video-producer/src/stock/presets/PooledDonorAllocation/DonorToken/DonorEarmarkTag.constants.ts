/**
 * The earmark tag a donor token hangs, and the box its request ordinal is
 * held to, in token coordinates. The ordinal's baseline is at y 17.
 * `useDonorTokenPresentation` picks the variant for the data face, then
 * `DonorToken` draws its path and `DonorRequestOrdinal` fits to its bounds.
 */
export const DONOR_EARMARK_TAG = {
  /**
   * Under a legacy data face the notch tip sits on the ordinal's baseline.
   * Classic checks no box, so its tag draws this path.
   */
  legacy: {
    path: "M-7 8 H7 V20 L0 17 L-7 20 Z",
    ordinalBounds: { x: -7, y: 8, width: 14, height: 9 },
  },
  /**
   * Under a curated data face the tag hangs one unit lower, so the notch
   * tip clears the digit's measured ink while the token moves.
   */
  curated: {
    path: "M-7 8 H7 V21 L0 18 L-7 21 Z",
    ordinalBounds: { x: -7, y: 8, width: 14, height: 10 },
  },
} as const;
