/** A rectangle on the stage, or the part of one that is the same for all. */
type Box = {
  /** Its left edge. */
  x: number;
  /** Its upper edge. */
  y: number;
  /** How wide it is. */
  width: number;
  /** How high it is. */
  height: number;
};

/** The room of a text, from the first baseline of its smallest letters. */
type WordRoom = Omit<Box, "height"> &
  Readonly<{
    /** Most lines it may take. */
    maxLines: number;
    /** The level no letter hangs below. */
    bottom: number;
  }>;

/** The record of all four entries, in stage units. */
export const LEDGER: Readonly<Box> = {
  x: 555,
  y: 100,
  width: 360,
  height: 404,
};

/** A stamp on the stage, beside the people. */
export const STAMP: Omit<Readonly<Box>, "y"> = {
  x: 262,
  width: 215,
  height: 60,
};

/** Room between the outline of a stamp and its name. */
export const STAMP_PADDING = 10;

/** One row of the record: its mark, the entry, and the account behind it. */
export const ROW = {
  /** The middle of the mark that stays in front of the entry. */
  markX: 568,
  /** Where the entry starts. */
  left: 580,
  /** Where the stamp ends. */
  right: 910,
  /** Room between the column of the entries and the stamps. */
  between: 6,
  /** How high a stamp in the record is. */
  height: 52,
  /** The upper edge of each row, two for each phase. */
  tops: [162, 220, 382, 440],
} as const;

/** The line that closes the block of shared entries. */
export const DIVIDER = {
  /** Its level. */
  y: 327,
  /** How far it stays from both sides of the record. */
  inset: 12,
} as const;

/** Where marks travel up and down, beside the record. */
export const GUTTER_X = 535;

/** The rooms of the words outside rows and stamps. */
export const WORD_ROOMS = {
  /** Names the record, above it. */
  ledger: { x: 555, y: 40, width: 350, maxLines: 4, bottom: 90 },
  /** Says what the team changes, above the people. */
  choice: { x: 45, y: 40, width: 430, maxLines: 3, bottom: 90 },
  /** The head of the shared entries. */
  shared: { x: 575, y: 127, width: 325, maxLines: 3, bottom: 158 },
  /** What the change leaves as it was, below the shared entries. */
  historyLimit: { x: 575, y: 291, width: 325, maxLines: 3, bottom: 321 },
  /** The head of the entries made with own accounts. */
  individual: { x: 575, y: 347, width: 325, maxLines: 3, bottom: 378 },
  /** The note at the foot of the stage. */
  example: { x: 45, y: 575, width: 870, maxLines: 2, bottom: 598 },
} as const satisfies Record<string, WordRoom>;

/** One person: the figure, the name under it, and the level of their stamp. */
export const PERSON = {
  /** The middle of both figures. */
  x: 85,
  /** The middle of the first head. */
  headY: 190,
  /** How far the second head is below the first. */
  step: 160,
  /** Where a guide starts, at the height of the middle of their own stamp. */
  reach: { x: 114, y: 15 },
  /** The room of the name, measured from the middle of the head. */
  name: { x: 45, y: 72, width: 205, maxLines: 3, bottom: 118 },
} as const satisfies Record<string, unknown>;
