/**
 * Padding (in px) added to each end of the X axis so the first and last
 * tick labels are not clipped by the chart container edge.
 */
export const X_AXIS_PADDING = {
  /** Left exposed by `X_AXIS_PADDING`. */
  left: 30,
  /** Right exposed by `X_AXIS_PADDING`. */
  right: 30,
} as const;

/** Font size of axis tick labels, in px. */
export const AXIS_TICK_FONT_SIZE = 12;

/**
 * Average glyph width as a fraction of the font size. Estimates how wide an
 * axis label is where its text cannot be measured.
 */
export const AXIS_TICK_CHAR_WIDTH_RATIO = 0.6;

/** Width of a Y axis whose tick labels fit the short number form, in px. */
export const Y_AXIS_WIDTH = 64;

/**
 * Bubble size range [minArea, maxArea] in pixels² passed to Recharts ZAxis.
 * Maps the smallest z value to ~10px radius and largest to ~32px radius.
 */
export const BUBBLE_SIZE_RANGE: [number, number] = [100, 3200] as const;

/**
 * Swatches matching CHART_COLORS for use in ColorInput components.
 * Uses Mantine CSS variables so they stay in sync with the theme.
 */
export const CHART_COLOR_SWATCHES = [
  "#228be6", // blue.6
  "#12b886", // teal.6
  "#fab005", // yellow.6
  "#fd7e14", // orange.6
  "#fa5252", // red.6
  "#be4bdb", // grape.6
  "#4c6ef5", // indigo.6
  "#15aabf", // cyan.6
  "#40c057", // green.6
  "#e64980", // pink.6
];

/**
 * Fixed color cycle used for pie, donut, funnel, and radar chart slices.
 * Expressed as Mantine color strings (e.g. `"blue.6"`). Plugin charts read
 * the same cycle from `SERIES_COLOR_NAMES` in
 * `packages/web/plugin-ui/src/useChartTheme/useChartTheme.ts`, so keep the
 * two in step.
 */
export const CHART_COLORS = [
  "blue.6",
  "teal.6",
  "yellow.6",
  "orange.6",
  "red.6",
  "grape.6",
  "indigo.6",
  "cyan.6",
  "green.6",
  "pink.6",
] as const;

/**
 * Time zone that query-result dates and timestamps are displayed in.
 *
 * DuckDB `DATE` and `TIMESTAMP` values carry no time zone, and DuckDB-Wasm
 * hands them to JavaScript as epoch milliseconds measured in UTC. Showing them
 * in the browser's zone moves them: a user in New York saw `2022-01-01` as
 * `2021-12-31 19:00`. Rendering in UTC shows the wall-clock value that is
 * stored.
 */
export const QUERY_RESULT_TIMEZONE = "UTC";
