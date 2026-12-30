/** The frames a bar is filled on, on every theme. */
export type FillCues = {
  /** The first part starts to fill, from the zero of the bar. */
  fill: number;
  /** The bar is full, and its amounts may be written. */
  full: number;
  /** The amounts can be read. */
  read: number;
};

/** The frames of both periods. */
export const FILL_CUES: readonly FillCues[] = [
  { fill: 12, full: 46, read: 52 },
  { fill: 85, full: 117, read: 122 },
];

/** The end of the agreement, between both periods. */
export const TERM_CUES = {
  /** The sign comes up over the shared part. */
  sign: 53,
  /** Its handle starts to turn. */
  turn: 58,
  /** The handle lies across, and the words about it come. */
  closed: 78,
  /** The words can be read. */
  read: 84,
} as const;
