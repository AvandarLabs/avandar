/** Names of the clips that end where a paper goes out of sight. */
export type BallotClipIds = {
  /** Ends at the closed lid, for papers dropping into the box. */
  lid: string;
  /** Ends at the open box and the side screen, which stand level. */
  opening: string;
};

/** The clips of one drawn graphic, whose ID keeps them apart on a page. */
export function getBallotClipIds(graphicId: string): BallotClipIds {
  return {
    lid: `${graphicId}-above-lid`,
    opening: `${graphicId}-above-opening`,
  };
}
