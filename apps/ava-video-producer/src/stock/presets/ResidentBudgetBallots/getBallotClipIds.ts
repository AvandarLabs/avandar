/** Names of the clips that end where a paper goes out of sight. */
export type BallotClipIds = {
  /** Ends at the slot in the closed lid, for papers dropping into the box. */
  slot: string;
  /** Ends at the open box and the side screen, which stand level. */
  opening: string;
};

/** The clips of one drawn graphic, whose ID keeps them apart on a page. */
export function getBallotClipIds(graphicId: string): BallotClipIds {
  return {
    slot: `${graphicId}-above-slot`,
    opening: `${graphicId}-above-opening`,
  };
}
