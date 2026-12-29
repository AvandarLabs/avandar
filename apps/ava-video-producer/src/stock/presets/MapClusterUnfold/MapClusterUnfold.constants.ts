/** The plotted rectangle drawn by `MapClusterUnfold` and used for text fit. */
export const MAP_PLOT = {
  /** Left edge of the plotted map in canvas pixels. */
  x: 48,
  /** Top edge of the plotted map in canvas pixels. */
  y: 140,
  /** Width of the plotted map in canvas pixels. */
  width: 480,
  /** Height of the plotted map in canvas pixels. */
  height: 360,
} as const;

/** The list of points beside the map, one row for each. */
export const POINT_LIST = {
  /** Its left edge. */
  x: 556,
  /** The room for an entry, with its ID. */
  width: 356,
  /** The first entry's baseline. */
  y: 153,
  /** From one entry to the next. */
  rowHeight: 44,
  /** From an entry down to its ID, where a row has no room for both. */
  toId: 29,
} as const;

/** The names of the groups under the map, one column for each. */
export const GROUP_LIST = {
  /** From one group to the next. */
  columnStep: 162,
  /** The room for a name. */
  columnWidth: 150,
  /** The first baseline of a name. */
  y: 519,
  /** The middle of a group's count. */
  countY: 578,
} as const;

/** The ring drawn by `LocationBadge` and measured by `LocationBadgeValue`. */
export const LOCATION_BADGE_RADIUS = 14;

/** The marks of points. */
export const POINT_MARK = {
  /** A point with free space around it. */
  radius: 10,
  /** A point that others stand close to. */
  leastRadius: 5,
  /** The smallest mark with room for a number. */
  numberRadius: 8,
  /** The ring at the place of a point that is away. */
  originRadius: 3,
  /** The least space between two marks. */
  gap: 2,
} as const;
