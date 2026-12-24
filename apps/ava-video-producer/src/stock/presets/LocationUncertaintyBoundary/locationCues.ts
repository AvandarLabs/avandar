/** The frames on which something new is known about the records. */
export const LOCATION_CUES = {
  /** The circles set out from their points. */
  circlesGrow: 39,
  /** Every circle has the radius that was given for it. */
  circlesWhole: 73,
  /** The possible districts and the answer of every record. */
  answers: 74,
  /** The answers are fully there under every theme. */
  answersLast: 90,
  /** How many records have an answer, how many have none, and all of them. */
  counts: 102,
  /** The counts are fully there under every theme. */
  countsLast: 118,
} as const;
