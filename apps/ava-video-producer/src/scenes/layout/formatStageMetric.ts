import { SceneGeometry } from "./SceneGeometry";

/** Formats a finite metric with fixed precision for scene labels. */
export function formatStageMetric({
  value,
  precision = 0,
}: Readonly<{
  value: number;
  precision?: number;
}>): string {
  SceneGeometry.assertFinite({ value, name: "metric value" });
  if (!Number.isInteger(precision) || precision < 0 || precision > 6) {
    throw new Error("Metric precision must be an integer from 0 to 6");
  }
  const rounded = Number(value.toFixed(precision));
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(Object.is(rounded, -0) ? 0 : rounded);
}
