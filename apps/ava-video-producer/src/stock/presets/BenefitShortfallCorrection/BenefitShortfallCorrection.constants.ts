/** Where the wells of a payment stand, and what surrounds them. */
export const PAYMENT_LAYOUT = {
  /** The middle of each payment's row, for one payment or two. */
  rowY: { single: [350], paired: [262, 430] },
  /** The middle of the first well. */
  wellX: 330,
  /** From one well to the next. */
  wellStep: 68,
  /** The size of a well. */
  wellRadius: 23,
  /** The size of a unit, which leaves a rim of its well free. */
  tokenRadius: 18,
  /** From the middle of a row to the edge of its tray. */
  trayReach: 31,
  /** The correction envelope, from the middle of its row. */
  envelope: { top: 44, bottom: 84 },
} as const;
