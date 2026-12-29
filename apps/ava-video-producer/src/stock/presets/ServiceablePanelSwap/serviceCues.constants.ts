/** The frames on which each step of the swap starts and stands. */
export const SERVICE_CUES = {
  /** A hand goes to the latch, and is on it. */
  reach: { cue: 32, last: 42 },
  /** Both leaves of the latch slide apart. */
  open: { cue: 43, last: 55 },
  /** The hand goes from the latch to the old part. */
  grip: { cue: 56, last: 63 },
  /** The old part comes out below the case. */
  takeOut: { cue: 64, last: 79 },
  /** It goes to its place at the side. */
  putAway: { cue: 80, last: 90 },
  /** The hand lets go of it. */
  release: { cue: 91, last: 94 },
  /** The worker goes to the new part. */
  walk: { cue: 91, last: 101 },
  /** The other hand goes to the new part. */
  gripNew: { cue: 97, last: 101 },
  /** The new part goes below the empty slot. */
  bring: { cue: 102, last: 114 },
  /** It goes up into the slot, and the free hand to the latch. */
  seat: { cue: 115, last: 127 },
  /** Both leaves of the latch slide together. */
  shut: { cue: 128, last: 139 },
  /** The hand on the seated part is out before the leaves come together. */
  letGo: { cue: 128, last: 131 },
  /** The words about the change, whole on their first frame. */
  words: 146,
} as const;
