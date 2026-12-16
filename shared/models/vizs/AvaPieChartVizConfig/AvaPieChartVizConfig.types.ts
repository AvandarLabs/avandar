import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";

/** Public type for ava pie chart viz config. */
export type AvaPieChartVizConfig = {
  vizType: "pie";

  /**
   * The column whose values label each slice (name / category).
   * This is a stable result-column ID.
   */
  nameKey: QueryColumn.Id | undefined;

  /**
   * The numeric column whose values determine slice size.
   * This is a stable result-column ID.
   */
  valueKey: QueryColumn.Id | undefined;

  /** Render the chart as a donut instead of a filled pie. */
  isDonut: boolean;

  /**
   * Render a label on each slice when `true`. Labels show either the
   * raw value or a percentage based on `labelsType`.
   */
  withLabels: boolean;

  /** Controls what each label displays. Defaults to `"value"`. */
  labelsType: "value" | "percent";

  /**
   * Optional per-slice color overrides, keyed by the slice's name value.
   * Values are CSS color strings (e.g. `"#ff0000"` or `"blue.6"`).
   */
  seriesColors?: Record<string, string>;
};
