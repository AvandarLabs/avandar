/** Corner of the capsule, which rounds its ends completely. */
export const BUS_CORNER = 29;
/** How strongly the accent tints the capsule. */
export const BUS_FILL_ALPHA = 0.045;
/** Type size of the numbers over and under the cards. */
export const ENDPOINT_NUMBER_SIZE = "11";
/** Distance between the centers of neighboring cards in a row. */
export const CARD_SPACING = 260;

/** A size in canvas units. */
type Size = {
  /** Extent from left to right. */
  width: number;
  /** Extent from top to bottom. */
  height: number;
};
/** The box of the shared bus every endpoint connects to. */
export const CAPSULE: Readonly<Size> &
  Readonly<{
    /** Left edge. */
    x: number;
    /** Top edge. */
    y: number;
  }> = { x: 136, y: 277, width: 688, height: 58 };
/** The box of one producer or subscriber card. */
export const CARD: Readonly<Size> = { width: 120, height: 72 };

/** Where the parts of one row of cards stand. */
type Row = {
  /** Top edge of the cards. */
  cardTop: number;
  /** Baseline of the names. */
  labelY: number;
  /** Baseline of the numbers outside the cards. */
  numberY: number;
};
/** Where the producers stand over the bus. */
export const PRODUCER_ROW: Readonly<Row> = {
  cardTop: 121,
  labelY: 163,
  numberY: 101,
};
/** Where the subscribers stand under the bus. */
export const SUBSCRIBER_ROW: Readonly<Row> = {
  cardTop: 418,
  labelY: 460,
  numberY: 520,
};
