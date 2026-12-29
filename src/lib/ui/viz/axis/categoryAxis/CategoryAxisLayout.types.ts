/** Where the plot sits in its chart, in px. */
export type PlotGeometry = {
  chartHeight: number;
  plotLeft: number;
  plotWidth: number;
};

/**
 * How ticks sit along the axis. A `"band"` axis gives each tick a slot and
 * centers it there, as bar charts do. A `"point"` axis puts the first and
 * last ticks at the ends, as line and area charts do.
 */
export type SlotType = "band" | "point";

/** One label as drawn. */
export type CategoryAxisLabel = {
  fullText: string;
  lines: string[];
  isShortened: boolean;
};

/** How to draw a chart's X axis labels so that all of them fit. */
export type CategoryAxisLayout = {
  /** Degrees to turn each label. `0` is flat, and negative slants up. */
  angle: number;

  /** Draw a label at every Nth tick, starting from the first. */
  everyNth: number;

  /** Height of the axis, in px. */
  height: number;

  /** Space between the ends of the plot and the first and last ticks. */
  padding: { left: number; right: number };

  /** One entry per row of data, including labels that are skipped. */
  labels: CategoryAxisLabel[];
};

/** What the label layout needs to know about one chart. */
export type CategoryAxisLayoutOptions = {
  /** The full label of every row. Must not be empty. */
  labels: readonly string[];
  geometry: Readonly<PlotGeometry>;
  slotType: SlotType;

  /** An angle someone chose, or undefined to choose the best layout. */
  fixedAngle: number | undefined;

  /** Whether a reader can fill in skipped labels, as with dates. */
  isOrdered: boolean;
  measureText: (text: string) => number;
};

/** The layout options, plus sizes that every kind of layout needs. */
export type LayoutContext = CategoryAxisLayoutOptions & {
  widestLabel: number;
  maxHeight: number;

  /** Space left of the plot, under the Y axis, that labels may use. */
  leftRoom: number;
  minPadding: number;
};
