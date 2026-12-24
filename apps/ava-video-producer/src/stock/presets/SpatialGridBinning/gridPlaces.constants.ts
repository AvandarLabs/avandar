/** The plot of the points. */
export const PLOT = {
  /** Its left edge. */
  x: 48,
  /** Its upper edge. */
  y: 164,
  /** How long each of its sides is. */
  size: 330,
} as const;
/** The boxes the points are counted in. */
export const BOXES = {
  /** The left edge of the first column. */
  x: 450,
  /** The upper edge of the first row. */
  y: 164,
  /** All columns together. */
  width: 420,
  /** All rows together. */
  height: 300,
} as const;
/** The size of a point, wide enough for two figures. */
export const TOKEN_RADIUS = 11;
/**
 * The lines of a label whose room holds one. A second line is allowed, but it
 * never fits above the end of the room. Letters that a theme sets far apart
 * therefore move closer, where a label of one line would be refused.
 */
export const ONE_LINE = 2;
/** The rooms inside each box, from its edges. */
export const BOX_ROOMS = {
  /** From the left edge to the address. */
  addressLeft: 10,
  /** The baseline of the address. */
  addressY: 20,
  /** Where the room of the address ends. */
  addressBottom: 25,
  /** The baseline of the count. */
  countY: 26,
  /** The count ends this far from the right edge. */
  countRight: 12,
  /** The room of the count. */
  countWidth: 50,
  /** Where the room of the count ends. */
  headBottom: 33,
  /** Seats stand in the middle between here and `seatsBottom`. */
  seatsTop: 34,
  /** From the lower edge up to where the room of the seats ends. */
  seatsBottom: 22,
  /** From the lower edge up to the middle of the one seat of a full box. */
  fullSeatUp: 36,
  /** From the lower edge up to the middle of the lane tokens pass through. */
  laneUp: 9,
  /** The middle of the first seat. */
  seatLeft: 20,
  /** From one seat to the next. */
  seatStep: 26,
  /** The list of keys starts here, beside the one seat of a full box. */
  keysLeft: 38,
  /** The list ends this far from the right edge. */
  keysRight: 8,
  /** The list starts here. */
  keysTop: 33.5,
  /** From the lower edge up to where the list ends. */
  keysBottom: 18,
  /** Keys side by side in the list. */
  numKeyColumns: 4,
  /** Lines of the list. All points together fill it. */
  numKeyRows: 3,
} as const;
/** How far a counted token makes room for the next one on the same seat. */
export const SEAT_PUSH = 25;
/** A box with more points than this has one seat and a list of keys. */
export const MOST_SEATS = 4;
