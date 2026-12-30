/** The frames on which the two groups agree, set out, arrive and greet. */
export const REUNION_CUES = {
  /** The lead of each group has a hand on the group's card, which answers. */
  agreed: [36, 54],
  /** The last frame before anybody takes a step. */
  held: 70,
  /** The last person is in place. */
  arrived: 108,
  /** Everybody has turned to the others and stands in the greeting. */
  greeted: 119,
} as const;
