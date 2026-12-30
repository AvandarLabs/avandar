/** When each part of the story starts, in frames of the clip. */
export const CATCHMENT_CUES = {
  /** The first area. The others follow in equal slots. */
  areas: 12,
  /** The end of the last area's slot. */
  areasDrawn: 39,
  /** The first areas answer on the home that lies in more than one. */
  answers: 40,
  /** The other areas answer on it. */
  otherAnswers: 48,
  /** One common fill takes over from the single areas. */
  union: 56,
  /** The common fill is whole. */
  unionWhole: 71,
  /** Homes inside are marked. */
  covered: 72,
  /** Homes outside are marked. */
  outside: 88,
  /** All three totals. */
  totals: 106,
} as const;
