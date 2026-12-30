/** The frames on which things appear. No theme moves them. */
export const SHELTER_CUES = {
  /** From here on the outline of the floor is gone if it is switched off. */
  outlineOff: 36,
  /** The other roles step back and the first share leaves the plan. */
  shares: 40,
  /** The last share lies on the ruler. */
  sharesLanded: 66,
  /** The areas of the roles and the usable area are told. */
  usable: 69,
  /** The area for each place is told. */
  benchmark: 70,
  /** The first place is cut from the ruler. */
  divide: 82,
  /** All places are cut. */
  divided: 90,
  /** The places are told, and the rest. */
  places: 91,
  /** The registered people are told. */
  registered: 104,
  /** The people beyond the places are told. */
  shortfall: 124,
  /** The spare places are told. */
  spare: 124,
} as const;

/** The frame by which each fade is over, however slow a theme is. */
export const SHELTER_FADE_ENDS = {
  /** The other roles have stepped back. */
  quiet: 58,
  /** The area for each place can be read. */
  benchmark: 82,
  /** The places can be read, and the rest. */
  places: 103,
  /** The registered people can be read. */
  registered: 118,
} as const;
