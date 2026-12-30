/** The part of the stage that the table and its rows share. */
export const STAGE = {
  /** The left edge of the captions and of both tables. */
  left: 52,
  /** The right edge of both tables. */
  right: 908,
  /** Under the title of the graphic. */
  top: 70,
  /** The lowest the count of missing cells may reach. */
  bottom: 562,
};

/** From one part of the graphic to the next, from top to bottom. */
export const HEIGHTS = {
  /** A caption over a table. */
  caption: 26,
  /** Between the wide table and the caption of the result. */
  gap: 20,
  /** The count of missing cells, right under the last row. */
  count: 36,
  /** The highest a row may be. */
  mostRow: 48,
};

/** The line height that text keeps room for, as a part of the type size. */
export const LINE = 1.3;
/** Between the side of the dashed box and the word in it. */
export const BOX_PAD = 5;
/** What keeps a caption clear of the top line of its table. */
export const CAPTION_GAP = 4;
/** Between the edge of a card and the mark that lights it up. */
export const MARK_INSET = 3;
/** Between the name of a measure and its unit. */
export const UNIT_GAP = 4;
/** What keeps the words of a card clear of its edge and of a mark. */
export const CARD_PAD = 8;

/** Between the side of a card and its words, at this type size. */
export function getSidePad(fontSize: number): number {
  return fontSize / 2 + 3;
}

/** The sign of a left out cell: half its width, and what it stands clear of. */
export function getSignMetrics(fontSize: number): {
  radius: number;
  gap: number;
} {
  return { radius: 0.36 * fontSize, gap: 0.45 * fontSize };
}
