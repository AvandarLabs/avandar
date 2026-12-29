/** The square that stands for the map. Sites are placed in percent of it. */
export const AREA_MAP = {
  /** Its left edge. */
  x: 48,
  /** Its upper edge. */
  y: 148,
  /** The length of each side. */
  size: 400,
} as const;

/** The list of sites beside the map, one row for each. */
export const AREA_LIST = {
  /** Its left edge. */
  x: 516,
  /** The room for a name. */
  width: 396,
  /** The first name's baseline. */
  y: 171,
  /** From one site to the next. */
  rowHeight: 68,
  /** From a name down to the middle of its value and its tiles. */
  toValue: 26,
  /** Where the tiles of a site start that has no room for them on the map. */
  tilesX: 556,
} as const;

/** From a baseline to the middle of figures, as a share of the type size. */
export const FIGURE_MIDDLE = 0.36;

/** The room of a site's number, or of a value beside its disc. */
export const TAG_ROOM = {
  /** The widest a number may get. */
  width: 32,
  /** From its middle to the end of the room under it. */
  height: 16,
} as const;

/** The key for one unit, under the list. */
export const AREA_KEY = {
  /** The middle of its tile and of its disc. */
  x: 534,
  /** The same, from above. */
  y: 452,
  /** The left edge of its texts. */
  textX: 566,
  /** The room for its texts. */
  textWidth: 346,
} as const;

/** The comparison of the first two sites, under the key. */
export const AREA_COMPARISON = {
  /** The baseline of the ratio of the areas. */
  areaY: 512,
  /** The baseline of the ratio of the radiuses. */
  radiusY: 544,
  /** The first radius line. */
  lineY: 565,
  /** From the first radius line to the second. */
  lineStep: 20,
  /** Where both lines start. */
  lineX: 556,
  /** The longest a line may get. */
  lineWidth: 356,
  /** The most times larger than on the map that the radiuses are drawn. */
  mostEnlarged: 6,
} as const;
