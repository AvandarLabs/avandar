import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** Where one text of the picture stands and how much room it may take. */
export type LabelPlace = {
  x: number;
  /** The baseline that stays put, whatever the text wraps to. */
  baseline: number;
  /** Whether that is the first line, or the last with the rest above it. */
  keeps: "first" | "last";
  width: number;
  /** The size the text is set at unless it does not fit. */
  fontSize: FitTextSize;
  maxLines: number;
  /** How far down, or up, letters may reach before they meet a neighbor. */
  edge: number;
};

/** The two rows of names over the hill. */
const NAME = { width: 415, fontSize: 16, maxLines: 3, keeps: "first" } as const;
const NAME_ROWS = {
  place: { ...NAME, baseline: 30, edge: 66 },
  decision: { ...NAME, baseline: 82, edge: 124 },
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
    fontSize: 16,
    maxLines: 3,
    edge: 130,
  },
  /** Stands under the seated treatment, below the hill's cut face. */
  intervention: {
    x: 365,
    baseline: 434,
    keeps: "first",
    width: 540,
    fontSize: 16,
    maxLines: 2,
    edge: 460,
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
    width: 265,
    fontSize: 16,
    maxLines: 3,
    edge: 458,
  },
  /** The mass of each column. */
  amount: {
    baseline: 529,
    keeps: "last",
    width: 265,
    fontSize: 28,
    maxLines: 3,
    edge: 501,
  },
  /** All three masses in one line. */
  balance: {
    x: 45,
    baseline: 562,
    keeps: "first",
    width: 860,
    fontSize: 24,
    maxLines: 1,
    edge: 570,
  },
  /** Stays in view all along, under everything else. */
  disclaimer: {
    x: 45,
    baseline: 588,
    keeps: "first",
    width: 860,
    fontSize: 18,
    maxLines: 1,
    edge: 600,
  },
} as const;
