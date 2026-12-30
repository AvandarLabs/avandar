/** The frames on which each step starts and stands. */
export const LOCK_CUES = {
  /** The guides from each strip to the key it asks for first go away. */
  guides: { cue: 45, last: 52 },
  /** The tile that is out of order leaves its row. */
  lift: { cue: 53, last: 61 },
  /** Both tiles of its strip change columns. */
  cross: { cue: 62, last: 76 },
  /** The tile joins its row again. */
  land: { cue: 77, last: 85 },
  /** The words about the result, once both keys lie on their trays. */
  after: 157,
} as const;

/** One way of a key. */
type KeyMove = { cue: number; last: number };

/** The ways of each key, in the common order of the resources. */
export const KEY_CUES: ReadonlyArray<
  Record<"first" | "second", { take: KeyMove; give: KeyMove }>
> = [
  {
    first: { take: { cue: 92, last: 96 }, give: { cue: 112, last: 116 } },
    second: { take: { cue: 124, last: 128 }, give: { cue: 147, last: 151 } },
  },
  {
    first: { take: { cue: 102, last: 106 }, give: { cue: 117, last: 121 } },
    second: { take: { cue: 134, last: 138 }, give: { cue: 152, last: 156 } },
  },
];
