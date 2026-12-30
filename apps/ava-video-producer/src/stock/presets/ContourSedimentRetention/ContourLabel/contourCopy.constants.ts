/** Where one text of the picture stands and how much room it may take. */
export type LabelPlace = {
  x: number;
  /** Where the kept line stands, unless large type needs it to give way. */
  baseline: number;
  /** Which line stands there: the first, or the last under the rest. */
  keeps: "first" | "last";
  width: number;
  /** The step of the theme's type scale the text is set in where it fits. */
  step: string;
  maxLines: number;
  /** How far up and down letters may reach before they meet a neighbor. */
  top: number;
  bottom: number;
};

/** The two rows of names over the hill. */
const NAME = { width: 415, step: "md", maxLines: 3, keeps: "first" } as const;
const NAME_ROWS = {
  place: { ...NAME, baseline: 30, top: 4, bottom: 66 },
  decision: { ...NAME, baseline: 82, top: 66, bottom: 124 },
} as const;
const COLUMNS = { left: 45, right: 500 } as const;

/** Places of the texts around the hill. Read by `ContourLabels`. */
export const HILL_COPY = {
  slope: { ...NAME_ROWS.place, x: COLUMNS.left },
  period: { ...NAME_ROWS.place, x: COLUMNS.right },
  actor: { ...NAME_ROWS.decision, x: COLUMNS.left },
  action: { ...NAME_ROWS.decision, x: COLUMNS.right },
  /** Stands on the dashed line at the exit. */
  exit: {
    x: 710,
    baseline: 270,
    keeps: "last",
    width: 200,
    step: "md",
    maxLines: 3,
    top: 130,
    bottom: 275,
  },
  /** Stands under the seated treatment, below the hill's cut face. */
  intervention: {
    x: 365,
    baseline: 434,
    keeps: "first",
    width: 540,
    step: "md",
    maxLines: 2,
    top: 418,
    bottom: 460,
  },
} as const satisfies Record<string, LabelPlace>;

/** Places of the amounts and what they count. Read by `SedimentQuantities`. */
export const QUANTITY_COPY = {
  /** Left edges of the incoming, retained and exported columns. */
  columns: [45, 345, 645],
  /** What each column counts, right above its amount. */
  term: {
    baseline: 495,
    keeps: "last",
    width: 285,
    step: "md",
    maxLines: 3,
    top: 458,
    bottom: 500,
  },
  /** The mass of each column. */
  amount: {
    baseline: 529,
    keeps: "last",
    width: 265,
    step: "28",
    maxLines: 3,
    top: 501,
    bottom: 538,
  },
  /** All three masses in one line. */
  balance: {
    x: 45,
    baseline: 562,
    keeps: "first",
    width: 860,
    step: "6xl",
    maxLines: 1,
    top: 538,
    bottom: 570,
  },
  /** Stays in view all along, under everything else. */
  disclaimer: {
    x: 45,
    baseline: 588,
    keeps: "first",
    width: 860,
    step: "xl",
    maxLines: 1,
    top: 570,
    bottom: 600,
  },
} as const;
