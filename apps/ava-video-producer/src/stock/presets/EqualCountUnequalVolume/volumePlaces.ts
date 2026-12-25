/** The one scale all bytes are measured on. */
export const SCALE = {
  /** Its zero, where every bar starts. */
  x: 440,
  /** The length of its maximum. */
  width: 460,
  /** Its line, over both shelves. */
  y: 122,
  /** The baseline of its two numbers. */
  numbersY: 111,
};

/** The two shelves. */
export const SHELVES = {
  /** The top of the first one. */
  y: 88,
  /** From one to the next. */
  pitch: 222,
};

/** The words of a shelf and of the stage on the left. */
export const WORDS = {
  /** Where they start. */
  x: 55,
  /** The room up to the bars. */
  width: 365,
  /** The room across the stage. */
  fullWidth: 840,
};

/** The tabs of a shelf, one for each counted item. */
export const TABS = {
  /** From the top of a shelf to the first one. */
  y: 54,
  /** From one to the next. */
  pitch: 39,
  /** How high each is, whatever its item holds. */
  height: 34,
};

/** The bars of items and of totals. */
export const BARS = {
  /** How thick each is. */
  height: 16,
  /** From the top of a shelf to its total. */
  totalY: 182,
  /** What is cut out of a total between two of its pieces. */
  cut: 2,
};

/** Where the words of the stage end on the right. */
export const RIGHT_EDGE = 950;

/** The top of a shelf. */
export function getShelfTop(index: number): number {
  return SHELVES.y + index * SHELVES.pitch;
}

/** The top of the tab of an item, on a shelf with this top. */
export function getTabTop({
  shelfY,
  index,
}: Readonly<{ shelfY: number; index: number }>): number {
  return shelfY + TABS.y + index * TABS.pitch;
}

/** How long some bytes are on the scale. */
export function getByteLength({
  bytes,
  maximum,
}: Readonly<{ bytes: number; maximum: number }>): number {
  return (SCALE.width * bytes) / maximum;
}
