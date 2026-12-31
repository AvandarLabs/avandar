/**
 * Curve interpolation options for line and area charts.
 * Maps to Mantine Charts' `LineChartCurveType` / `AreaChartCurveType`.
 */
export type CurveType = "linear" | "natural" | "monotone" | "step";

/**
 * The curve of a line or area whose series has none saved. Straight segments
 * never suggest values that are not in the data.
 */
export const DEFAULT_CURVE_TYPE = "linear" as const satisfies CurveType;
