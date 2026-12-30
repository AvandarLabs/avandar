/** The frames on which each part of the refresh answers. */
export const REFRESH_CUES = {
  /** The first row of the source stands in the rail. */
  rail: 36,
  /** All rows of the source stand. */
  railEnd: 67,
  /** The first case is marked with what the source will do to it. */
  plan: 68,
  /** All cases are marked. */
  planEnd: 105,
  /** The marked rows step back, so the cases have the eye again. */
  calm: 106,
  /** They are back at rest. */
  calmEnd: 130,
  /** Names, notes, heading and count change together, on this one frame. */
  apply: 139,
};
