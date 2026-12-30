/** The rooms of the words in a row, from their usual first baselines. */
export const CASE_ROOMS = {
  /** The name of a case, with the sign under it still to come. */
  name: { y: 0, bottom: 58, width: 260, maxLines: 3 },
  /** The sign for a case on the other side of the globe. */
  sign: { y: 0, bottom: 14, width: 260, maxLines: 2 },
} as const;

/** What the sign says. */
export const OFF_VIEW = "Off view";
