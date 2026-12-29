/** Where things of the meeting stand on the 960 by 600 stage. */
export const REUNION_PLACES = {
  /** The ground everybody walks on. */
  ground: 440,
  /** The hips are 18 over this line and the feet 7 under it. */
  person: 430,
  /** From one person to the next. */
  spacing: 84,
  /** The middle of a group that waits, and of its card. */
  groups: [
    { middle: 136, cardLeft: 40 },
    { middle: 824, cardLeft: 700 },
  ],
  /** An invitation card, above the heads of its group. */
  card: { top: 210, width: 220, height: 116 },
  /** The box for the check, under the card and beside the lead's head. */
  checkBox: { fromLead: 3, width: 36, height: 36 },
  /** The line the canopy hangs from, between two posts at the far sides. */
  line: { y: 205, left: 20, right: 940 },
  /** The middle of the canopy, its lower edge and its highest point. */
  canopy: { middle: 480, eaves: 336, ridge: 296 },
} as const;
