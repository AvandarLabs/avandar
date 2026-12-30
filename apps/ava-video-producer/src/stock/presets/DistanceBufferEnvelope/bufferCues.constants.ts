/** The frames on which a radius becomes a circle and judges the points. */
export const BUFFER_CUES = {
  /** The radius is laid out from the origin. */
  ruler: 13,
  /** The radius has its full length. */
  rulerWhole: 38,
  /** The arm sets out on the radius and draws the circle. */
  sweep: 39,
  /** The circle is closed. */
  closed: 89,
  /** All points are judged by the circle, at once. */
  judge: 90,
  /** Every verdict can be read. */
  judged: 100,
  /** The arm has faded, and nothing has left yet. */
  armGone: 109,
  /** The first copy leaves. */
  copies: 110,
  /** The last copy lies in the result at the latest. */
  copiesLanded: 142,
  /** The count of a circle that holds no point. */
  empty: 143,
} as const;
