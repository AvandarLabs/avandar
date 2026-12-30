/** The columns everything stands between. */
export const STAGE_X = {
  /** Where the groups, the path and the title start. */
  left: 44,
  /** Where the last group ends. */
  right: 916,
};

/** The heads of the groups, a row above their compartments. */
export const HEAD_ROW = {
  /** The top of a head. */
  y: 164,
  /** Leaves a gap over the compartments. */
  height: 30,
  /** The baseline of the names. */
  baseline: 184,
};

/** The compartments, and later the window of the chosen one. */
export const WINDOW_Y = {
  /** Never moves, so no edge passes a head. */
  top: 200,
  /** Leaves the lower margin of the stage free. */
  bottom: 568,
};

/** The first baselines of the words around the records. */
export const BASELINES = {
  /** The title. */
  title: 50,
  /** The path from the root to the last level. */
  path: 112,
  /** What the row of groups is: a dimension, and later the context. */
  row: 152,
  /** What the window shows. */
  detail: 221,
  /** The second dimension, over its subgroups and then over their values. */
  dimension: 240,
};

/** Where the room under these words ends. */
export const WORD_BOTTOMS = {
  /** Over the path. */
  title: 92,
  /** Over the row of groups. The root may take two lines. */
  path: 135,
  /** Over the heads of the groups. */
  row: 160,
  /** Over the second dimension. */
  detail: 228,
  /** Over the boxes of the subgroups. */
  dimension: 247,
};

/** From the edge of a window to what stands in it. */
export const WINDOW_INSET = 12;
/** From the side of a box to the words at its left. */
export const WORD_INSET = 12;
/** Between two compartments. */
export const COLUMN_GAP = 10;

/** The boxes of the subgroups. */
export const SUBGROUP_Y = {
  /** Under the name of their dimension. */
  top: 249,
  /** Inside the first window. */
  bottom: 558,
  /** The baseline of their heads, midway between the edge and the cards. */
  baseline: 268,
};

/** The room for cards in the overview, in one window, and in two. */
export const CARD_ROOMS = {
  /** Right under the edge of a compartment. */
  overview: { top: 210, bottom: 558 },
  /** Under the words of the first window. */
  group: { top: 232, bottom: 556 },
  /** Under the heads of the subgroups. */
  subgroup: { top: 275, bottom: 547 },
};

/** The places of the records that are left. */
export const CELLS = {
  /** How many stand side by side. */
  numColumns: 2,
  /** Four rows hold the eight records there can be. */
  numRows: 4,
  /** Between two columns. */
  gapX: 12,
  /** The least between two rows. */
  gapY: 8,
};

/** The cards, and how much taller one is that also tells its value. */
export const CARD = {
  /** A card with a name and enough room around it. */
  mostHeight: 40,
  /** What the value adds to it. */
  valueHeight: 22,
  /** From the end of the name's part down to the value's baseline. */
  valueBaseline: 12,
  /** The least between two cards of a column. */
  leastGap: 6,
  /** The most, so a short column stays together. */
  mostGap: 8,
  /** From the side of a card to its words. */
  inset: 10,
};

/** The widest the parts of the path get. */
export const PATH_ROOMS = {
  /** On up to two lines. */
  root: 330,
  /** Each level, on one line. */
  level: 236,
};
