/** The columns and rows of all words, in units of the stage. */
export const MATERIAL_WORDS = {
  /** Where every row of words starts. */
  left: 45,
  /** How far the balance and the note may reach. */
  width: 865,
  /** Who acts and what they do, side by side over the bench. */
  heading: { y: 28, bottom: 49, rightX: 500, columnWidth: 448 },
  /** What the marks of the two ways into the output stand for. */
  key: { y: 60, bottom: 80 },
  /** The total of a zone, from its floor down. */
  total: { fromFloor: 28, lineStep: 15.6, depth: 5 },
  /** The name of a zone, from the last line of its total down. */
  name: { step: 16, maxLines: 6, bottom: 413 },
  /** The names of the parts, in rows of three. */
  legend: { y: 425.5, height: 141, step: 300, columnWidth: 262 },
  /** The balance, from the rows of names down. */
  equation: { step: 3, bottom: 580 },
  /** What the author wants to be noted about the numbers. */
  note: { y: 591, bottom: 598 },
  /**
   * The colored mark of a route: how far it lies below a floor, or from it to
   * the words behind it.
   */
  mark: { width: 14, height: 4, drop: 11, step: 21 },
} as const;

/** The words on a part, from its upper edge down. */
export const PART_WORDS = {
  /** What a part keeps free of words, on both sides together. */
  margin: 4,
  /** The number of a part. */
  number: { y: 14.5, bottom: 20 },
  /** The mass of a part, right above the mark of its route. */
  mass: { y: 30, bottom: 32.5 },
} as const;
