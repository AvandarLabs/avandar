/** The room of a text: its first baseline, and how far it may grow. */
type TextRoom = {
  /** The first baseline of its usual size. */
  y: number;
  /** Its most lines. */
  maxLines: number;
  /** The lowest its letters may reach. */
  bottom: number;
};

/** The title, on one line over everything. */
export const TITLE: TextRoom & Record<"x" | "width", number> = {
  x: 60,
  y: 34,
  width: 850,
  maxLines: 2,
  bottom: 47,
};

/** The two snapshots, side by side. Longer words make them higher. */
export const CARD = {
  /** The left edge of each. */
  x: { earlier: 60, revised: 492 },
  /** The width of both. */
  width: 418,
  /** The bottom of both. They grow up from here. */
  bottom: 152,
  /** Their height around short words. */
  leastHeight: 78,
  /** Their height around the longest words. */
  mostHeight: 104,
  /** Between the sides of a card and what stands in it. */
  padding: 16,
  /** What stays free over the words. */
  headroom: 4,
  /** What stays free under the words, for the accent. */
  footroom: 8,
  /** The room of the total at the right end. */
  figureWidth: 44,
  /** Between the words and the room of the total. */
  figureGap: 6,
  /** From the bottom of a card up to the middle of the accent in it. */
  accentRise: 4.5,
};

/** The size of the box that carries the number of a report. */
export const CHIP: Record<"width" | "height", number> = {
  width: 26,
  height: 16,
};

/** Late reports wait in one row under the revised snapshot. */
export const TRAY = {
  /** Its left edge, under that of the revised card. */
  x: CARD.x.revised,
  /** The width of its heading. */
  width: CARD.width,
  /** Where the heading's last line stands, and how far up it may grow. */
  heading: {
    restY: 199,
    top: 158,
    /** Its most lines. */
    maxLines: 3,
  },
  /** The middle of the first chip. */
  firstChipX: 505,
  /** The middle of all chips. */
  chipY: 214,
  /** From one chip to the next. */
  pitch: 37,
};

/** The columns of all days. One report is one unit high on every day. */
export const CHART = {
  /** The left end of the line under all days. */
  x: 68,
  /** How long that line is. The days share it evenly. */
  width: 480,
  /** Where the columns stand. */
  floor: 475,
  /** The height of one report. */
  unit: 18,
  /** From the edge of a day's share of the axis to its bar. */
  barInset: 12,
};

/** The number over each column. */
export const COUNT = {
  /** Its room, which is less than the narrowest day has. */
  width: 50,
  /** From the top of the column to the number. */
  gap: 5,
  /** How far the largest type reaches over its baseline. */
  mostHeight: 26,
};

/** What the numbers count, over the first column. */
export const UNIT = {
  /** From the letters of the numbers under it up to its last line. */
  gap: 9,
  /** The highest it may reach, clear of the cards. */
  top: 158,
  /** Beside the lane of the first column, as long as few lines hold it. */
  fewLines: 3,
  /** Or over several columns. */
  wideWidth: 400,
  /** The most lines over several columns. */
  mostLines: 4,
};

/** The names of the days under the axis. */
export const DAY_NAMES: TextRoom = { y: 493, maxLines: 4, bottom: 543 };
/** Between the names of two days. */
export const DAY_NAME_GAP = 6;

/** What the days are, under the lowest of their names. */
export const AXIS_TITLE = {
  /** From the letters of the names to its first baseline. */
  drop: 19,
  /** Its most lines. */
  maxLines: 3,
  /** The lowest its letters may reach. */
  bottom: 598,
};

/** The list of all reports. A short one ends level with the chart. */
export const ROSTER = {
  /** The middle of the numbers. */
  keyX: 610,
  /** The left edge of the names. */
  labelX: 630,
  /** The width of the names. */
  labelWidth: 280,
  /** The top of the longest list. */
  top: 231,
  /** From one row to the next. */
  pitch: 28,
};

/** How far beside its place a report comes down, or appears. */
export const LANE = 42;
