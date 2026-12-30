/** The map: a hundred units of the data across and down. */
export const MAP = {
  /** The left edge of the data. */
  x: 70,
  /** The top edge of the data. */
  y: 170,
  /** The length of a unit across. */
  unitX: 4.8,
  /** The length of a unit down. */
  unitY: 2.7,
  /** The card it lies on. */
  card: { x: 60, y: 160, width: 500, height: 290 },
} as const;

/** The number of a site, on the map and in the list. */
export const BADGE = {
  /** The radius of its outline. */
  radius: 11,
  /** The room it takes on the map with a ring around it. */
  room: 14,
  /** The radius of the dot on the site itself. */
  dot: 3,
  /** The radius that is kept free of texture around that dot. */
  halo: 6,
} as const;

/** The parts over the map, by name. */
export const PART_COLUMNS = {
  /** The left edge of the first part. */
  x: 40,
  /** From one part to the next. */
  pitch: 230,
  /** The sample of each part's texture. */
  swatch: { y: 66, width: 36, height: 16 },
} as const;

/** The list of sites, one row each. */
export const SITE_ROWS = {
  /** The left edge of the texture of a site's part. */
  textureX: 604,
  /** The middle of the numbers. */
  x: 638,
  /** The left edge of the names. */
  namesX: 660,
  /** The middle of the first row. */
  y: 162,
  /** From one row to the next. */
  pitch: 26,
} as const;
