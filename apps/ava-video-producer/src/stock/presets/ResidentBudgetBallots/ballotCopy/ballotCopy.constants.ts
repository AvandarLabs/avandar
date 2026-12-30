/** Columns and letter sizes of the texts around the papers. */

/** Width, type size and line budget of each text, in canvas units. */
export const HEADING_COLUMNS = {
  /** The heading beside the project symbols. */
  choices: { width: 270, fontSize: 14, maxLines: 3 },
  /** The heading of the count. */
  tally: { x: 48, width: 412, fontSize: 14, maxLines: 3 },
  /** What the count counts, under its heading. */
  unit: { x: 48, width: 412, fontSize: 12, maxLines: 2 },
  /** The label on the front of the box. */
  box: { width: 260, fontSize: 14, maxLines: 3 },
  /** A project's name, or the heading of the abstentions. */
  laneName: { fontSize: 14, maxLines: 4 },
} as const;

/** What letters may paint around a baseline, per unit of type. */
export const LETTER_REACH = {
  /** Capitals with an accent. */
  above: 1,
  /** Descenders. */
  below: 0.3,
} as const;

/** The middle of a line's letters above its baseline, per unit of type. */
export const LETTER_MIDDLE = 0.35;
