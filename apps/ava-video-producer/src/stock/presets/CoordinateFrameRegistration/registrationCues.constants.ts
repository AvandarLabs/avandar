/** The frames on which one grid is laid over the other and read. */
export const REGISTRATION_CUES = {
  /** The lines of both grids come up. */
  gridLines: 13,
  /** They are whole at the latest. */
  gridLinesWhole: 46,
  /** The second grid shows over the first one, as if both were the same. */
  overlay: 47,
  /** It can be seen whole, and sets out for its place. */
  overlayLeaves: 52,
  /** It rests where the transform puts it. */
  overlayRests: 73,
  /** Its lines have stepped back behind the points. */
  overlayQuiet: 79,
  /** The first landmark is found in the second grid. */
  firstContact: 80,
  /** The last one is. */
  lastContact: 104,
} as const;

/** The frames a mark takes at most to reach its full size. */
export const GROW_FRAMES = 5;
