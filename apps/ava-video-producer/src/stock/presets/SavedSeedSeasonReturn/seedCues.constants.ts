/** The frames on which each step of the two seasons happens. */
export const SEED_CUES = {
  /** The harvest is split: the kept part is picked up from the mat. */
  split: 24,
  /** The kept part is in the jar. */
  stored: 48,
  /** The time between the seasons starts, and the jar is closed. */
  storage: 49,
  /** A loss is picked up in the jar. Only now it gets its color. */
  spoiled: 74,
  /** The loss is far enough from the jar for the lid to come back. */
  cleared: 92,
  /** The loss is on the tray, and the jar is closed. */
  discarded: 100,
  /** The planting season starts. */
  planting: 101,
  /** The hand is on the bed and starts to draw the furrow. */
  furrow: 108,
  /** The furrow is there. The hand goes back for the seed. */
  ready: 115,
  /** The seed for sowing is picked up in the jar. */
  taken: 124,
  /** The seed for sowing is out of the jar, and the lid comes back. */
  emptied: 140,
  /** The sown seed lies in the bed. */
  sown: 144,
  /** The bar that splits the kept part comes under the places. */
  account: 145,
} as const;
