/** The frames on which each step of the comparison happens. */
export const FRACTION_CUES = {
  /** The hands go to the first part of each material. */
  reach: 22,
  /** The materials are divided into equal parts. */
  divide: 30,
  /** All parts are there, and none of them is chosen. */
  divided: 57,
  /** The chosen parts fill, one after the other. */
  choose: 58,
  /** The last one is full. The answers show, and the hands let go. */
  chosen: 85,
  /** The desks move together, where the input asks for it. */
  gather: 86,
  /** They stand at the shared table. */
  gathered: 109,
  /** A mark shows under each chosen part. */
  mark: 110,
  /** Nothing moves from here on. */
  settled: 122,
} as const;
