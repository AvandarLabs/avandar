/** A page's origin sits this far inside its paper's top left corner. */
export const PAPER_INSET = {
  /** Distance from the paper's left edge. */
  x: 16,
  /** Distance from the paper's top edge. */
  y: 8,
} as const;

/** Paper widths of a loose excerpt and of the page it is bound as. */
export const PAPER_WIDTH = {
  /** Width of the header and of every excerpt before they bind. */
  loose: 740,
  /** Width of the bound report. */
  bound: 800,
} as const;

/**
 * Type size, measure and line budget of each authored text. Sizes are
 * content: a report that needs more room gives up air and leading instead.
 */
export const REPORT_COPY = {
  /** Report title at the top of the header. */
  title: { fontSize: 24, width: 708, maxLines: 3 },
  /** Byline at the left of the header's last row. */
  byline: { fontSize: 14, width: 620, maxLines: 1 },
  /** Format at the right of the byline's row. */
  format: { fontSize: 14, width: 220, maxLines: 1 },
  /** Heading of one section. */
  heading: { fontSize: 18, width: 692, maxLines: 2 },
  /** Body of one section, below its heading. */
  body: { fontSize: 14, width: 692, maxLines: 5 },
  /** Name on the front of the tray. */
  destination: { fontSize: 14, width: 720, maxLines: 1 },
} as const;

/** Ink reach above and below a baseline, as a share of the type size. */
export const INK = {
  /** Reach of capitals, accents and CJK glyphs. */
  above: 1,
  /** Reach of descenders. */
  below: 0.3,
} as const;

/** Clear space kept around text inside a paper. */
export const CLEARANCE = 6;

/**
 * The empty strip at the foot of a page, which the next page of a stack or
 * the tray's lip may cover.
 */
export const CONTACT_STRIP = 8;

/** Width kept for a page number, beside the copy column. */
export const NUMBER_SLOT_WIDTH = 43;
