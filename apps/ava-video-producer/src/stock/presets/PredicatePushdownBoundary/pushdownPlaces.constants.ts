/** The border that copies cross. */
export const PUSHDOWN_BORDER = {
  /** Halfway between a row and the tray. */
  x: 500,
  /** Its upper end, beside the names of both sides. */
  top: 96,
} as const;

/** The rows at the source, and the two columns in them. */
export const PUSHDOWN_SOURCE = {
  /** The left edge of a row. */
  left: 48,
  /** From there to its right edge. */
  width: 432,
  /** The column of the keys. */
  key: { x: 60, width: 174 },
  /** The column of the values, which the condition docks over. */
  value: { x: 251, width: 207 },
  /** The middle of a row's verdict. */
  markX: 468,
} as const;

/** The condition, over the values once it is docked. */
export const PUSHDOWN_BADGE = {
  /** Its left edge at the query, where it starts. */
  startLeft: 675,
  /**
   * Its left edge at the source. The films look at the query from x 237 on,
   * so its outline stands clear of that edge.
   */
  dockLeft: 243,
  /** From its left edge to its right one. */
  width: 237,
  /** Its upper edge. */
  top: 168,
  /** From an edge to its words. */
  inset: 8,
} as const;

/** The place of the copies at the query. */
export const PUSHDOWN_TRAY = {
  /** Its left edge. */
  left: 528,
  /** From there to its right edge. */
  width: 384,
  /** From its left edge to that of a copy. */
  inset: 8,
} as const;

/** The size every label has room for. */
export const PUSHDOWN_USUAL_SIZE = 12;
