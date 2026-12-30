/** The hill's cut face in canvas units: one slope, then flat ground. */
export const HILL = {
  /** The upper end of the slope. */
  crest: { x: 80, y: 200 },
  /** Where the slope ends and the catchment's exit stands. */
  toe: { x: 750, y: 380 },
  /** Right edge of the flat ground. */
  right: 910,
  /** Lower edge of the cut face, clear of the caption under it. */
  base: 412,
  /** How far the hill's surface is seen to reach back behind its cut edge. */
  depth: 42,
} as const;

/** The treatment's own size and the two places it stands. */
export const TREATMENT = {
  /** From its uphill to its downhill side. */
  width: 24,
  /** Left edge while it waits beside the steward. */
  startX: 330,
  /** Top left corner once it is set into the slope. */
  seated: { x: 510, y: 290 },
  /** From its top to its foot along the uphill face. */
  height: 43.5,
  /** Clear air under its foot while it is carried. */
  carryHeight: 10,
} as const;

/** The incoming load where it waits, high on the slope. */
export const LOAD = {
  /** Its uphill end. */
  left: 110,
  /** Its whole length, which stands for the whole mass. */
  width: 160,
  /** The same all along, measured straight up. */
  thickness: 18,
} as const;

/** Where the exported part comes to rest. */
export const EXPORT_REST = {
  /** Its uphill end, past the exit. */
  left: 770,
  /** Its length when nothing is retained. */
  width: 130,
} as const;

/** Where the steward stands, by the middle of both feet. */
export const STEWARD = {
  /** Distance from the treatment's uphill face while carrying it. */
  reach: 35,
  /** Half the distance between the feet. */
  stride: 10,
  /** The place they watch from, behind everything the load runs over. */
  watch: {
    x: 400,
    /** How far back it is on the hill's surface. */
    back: 34,
  },
} as const;
