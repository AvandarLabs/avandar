/** The cards of the cells, two in a row, on both sides. */
export const CARD = {
  /** How wide a card is. */
  width: 170,
  /** How high a card is. The rest of its row is a lane for counts. */
  height: 76,
  /** From one column to the next. */
  columnStep: 190,
  /** From one row to the next. */
  rowStep: 100,
  /** The upper edge of the first row. */
  top: 170,
  /** The left edge of the first local column. */
  localX: 40,
  /** The left edge of the first public column. */
  publicX: 550,
} as const;
/** Cards in one row. */
export const NUM_COLUMNS = 2;
/** The rooms in a card, from its upper left corner. */
export const CARD_ROOMS = {
  /** Where the name starts. */
  nameX: 12,
  /** The room of the name. */
  nameWidth: 146,
  /** Its first baseline. */
  nameY: 16,
  /** Where its room ends. */
  nameBottom: 45,
  /** The baseline of the count. */
  countY: 65,
  /** Where the room of the count ends. */
  countBottom: 70,
  /** The room of the count, wide enough for 100. */
  countWidth: 64,
  /** The middle of a sign. */
  signY: 58,
} as const;
/** The gate in the lower edge of a local card, under its count. */
export const GATE = {
  /** How wide the gate is. */
  width: 44,
  /** How high the gate is. */
  height: 8,
} as const;
/** The panel around the local cards. */
export const LOCAL_PANEL = {
  /** Its left edge. */
  x: 26,
  /** Its upper edge. */
  y: 155,
  /** How wide it is. */
  width: 408,
  /** From the end of the last lane to its lower edge. */
  under: 4,
} as const;
/**
 * The lines of a label whose room holds one. A second line is allowed, but it
 * never fits above the end of the room. Letters that a theme sets far apart
 * therefore move closer, where a label of one line would be refused.
 */
export const ONE_LINE = 2;
