/** The rooms of the labels, from their usual first baselines. */
export const REFERRAL_ROOMS = {
  /** What the graphic shows, at the top. */
  caption: { y: 38, bottom: 68, width: 850, maxLines: 2 },
  /** The name of a service, whose area sets the width. */
  heading: { top: 74, y: 95, bottom: 138, maxLines: 3 },
  /** A name beside its person, from the center of the person. */
  name: { y: -5, bottom: 14, width: 206, maxLines: 3 },
  /** The words for a state, from the caption line of their row. */
  state: { y: 0, bottom: 19, width: 470, maxLines: 2 },
  /** A quantity of the ledger, whose column sets the width. */
  value: { y: 459, bottom: 468, maxLines: 1 },
  /** The words that name a quantity of the ledger. */
  label: { y: 480, bottom: 594, maxLines: 7 },
} as const;

/** The mark before a quantity that counts a state. */
export const LEDGER_MARKER = {
  /** From its left edge to its center. */
  radius: 7,
  /** From its left edge to the quantity. */
  width: 20,
  /** From the usual baseline of the quantity up to its center. */
  rise: 6.5,
};
