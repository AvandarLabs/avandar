/** The map, and the part of it that the middle of a pin may stand in. */
export const MAP = {
  /** Its left edge. */
  x: 30,
  /** Its upper edge. */
  y: 114,
  /** From its left edge to its right one. */
  width: 260,
  /** From its upper edge to its lower one. */
  height: 290,
  /** From an edge of the map to the first or last middle of a pin. */
  margin: 26,
} as const;
/** The size of a pin, wide enough for two figures. */
export const PIN_RADIUS = 9;
/** The size of the ring around a pin whose case belongs to the chosen day. */
export const RING_RADIUS = 13;
/** The chart of the days, with the unknown ones set apart on its right. */
export const CHART = {
  /** Its left edge. */
  x: 310,
  /** All columns together, with the gap before the unknown one. */
  width: 420,
  /** Nothing of the chart stands higher. */
  top: 114,
  /** The bottom of all stacks. */
  baseline: 336,
  /** From the last dated column to the unknown ones. */
  unknownGap: 12,
  /** The least width of the column of unknown days. */
  leastUnknownWidth: 84,
  /** The room between two stacks. */
  columnGap: 14,
  /** The greatest width of a block. */
  mostUnitWidth: 56,
  /** The height of the tallest stack at most. */
  stackHeight: 204,
  /** From one block to the next at most. */
  mostUnitPitch: 40,
  /** The room between two blocks of a stack. */
  unitGap: 2,
} as const;
/** The names under the columns. */
export const DAY_NAMES = {
  /** No name begins further left, right beside the map. */
  left: 293,
  /** The first baseline. */
  y: 354,
  /** Where their room ends. */
  bottom: 420,
  /** The lines a name may take. */
  maxLines: 5,
} as const;
/** The words under the column of unknown days. */
export const UNKNOWN_NAME = {
  /** The first baseline. */
  y: 354,
  /** Where their room ends. */
  bottom: 468,
  /** The lines they may take. */
  maxLines: 8,
  /** The widths that are tried for them beside the name of the last day. */
  widths: [82, 76, 70, 64, 58],
} as const;
/** The strips between the map and the chart that a line may go along. */
export const GUTTERS = [300, 296, 304] as const;
/** The list of all cases with their numbers and names. */
export const ROSTER = {
  /** Its left edge. */
  x: 744,
  /** The upper edge of the first row. */
  y: 114,
  /** Where the list ends at the latest. A longer one starts higher. */
  bottom: 591,
  /** A row for names on up to two lines. */
  rowHeight: 36,
  /** A row for names on three lines. */
  tallRowHeight: 43,
  /** The box around a number. */
  chip: 23,
  /** The left edge of the names. */
  nameX: 774,
  /** The column of the names. */
  nameWidth: 172,
} as const;
/** The ring and the name of the chosen day, under the map. */
export const DAY_KEY = {
  /** The middle of the ring. */
  signX: 43,
  /** The middle of the ring and of the name. */
  y: 421,
  /** The left edge of the name. */
  nameX: 66,
  /** The column of the name. */
  nameWidth: 232,
  /** Right above the highest words of the totals. */
  bottom: 428,
} as const;
/** The two totals, each with its words above it. */
export const TOTALS = {
  /** The baseline that the words end on. They grow upward from it. */
  wordsY: 500,
  /** The highest first baseline of the words. */
  wordsTop: 438,
  /** Where the room of the words ends. */
  wordsBottom: 504,
  /** The lines that words may take. */
  wordLines: 5,
  /** The baseline of a figure, and of a unit on one line beside it. */
  figureY: 534,
  /** Where the room of a figure ends. */
  figureBottom: 541,
  /** The room of a figure. */
  figureWidth: 64,
  /** From a figure to its unit. */
  unitGap: 8,
  /** The highest first baseline of a unit. */
  unitTop: 516,
  /** Where the room of a unit ends. */
  unitBottom: 597,
  /** The lines that a unit may take. */
  unitLines: 6,
} as const;
