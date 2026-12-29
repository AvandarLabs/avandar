/** Where the cases stand on the stage. */
export const STATIONS = {
  /** The first baseline of the first case. */
  y: 130,
  /** From one case to the next. */
  step: 145,
} as const;

/** The left column: what the case is, and what goes in. */
export const CAPTIONS = {
  /** Its left edge. */
  x: 45,
  /** How wide it is. */
  width: 205,
  /** Most lines of one text. */
  maxLines: 3,
  /** The baseline of the name, and the level it may reach down to. */
  name: { y: 0, bottom: 35 },
  /** The same for the input. */
  input: { y: 48, bottom: 84 },
} as const;

/** The column of both values. They never leave it. */
export const PAIR = {
  /** Its left edge. */
  x: 265,
  /** How wide it is. */
  width: 375,
  /** How high the slot of a value is. */
  height: 26,
  /** Room between the edge of a slot and its value. */
  padding: 14,
  /** The baselines of the words over the slots, from the first of the case. */
  captions: { expected: 0, observed: 58 },
  /** From the baseline of such a word to its slot. */
  slotDrop: 6,
} as const;

/** The column between the values and the result, where outlines move. */
export const ZONE = {
  /** The left edge of the moving outline. */
  x: 660,
  /** How wide the moving outline is. */
  width: 70,
  /** How high it is when it lies flat. */
  height: 30,
  /** Where it lies around the observed frame, from the first baseline. */
  target: 62,
  /** The observed frame is this much smaller on every side. */
  inset: 6,
} as const;

/** The column of the results. */
export const RESULT = {
  /** The left edge of the mark. */
  markX: 750,
  /** The left edge of the words. */
  wordsX: 776,
  /** Where the words end. */
  right: 915,
  /** The middle of the mark and of the first line. */
  y: 48,
  /** The level the words may reach down to. */
  bottom: 104,
  /** Most lines of the words. */
  maxLines: 4,
} as const;
