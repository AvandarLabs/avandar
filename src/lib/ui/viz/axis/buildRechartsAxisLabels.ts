import type { ChartStyle } from "$/models/vizs/ChartStyle.types";

type RechartsAxisLabelsOptions = {
  chartStyle: Readonly<ChartStyle> | undefined;
  xLabelOverride?: string;
  yLabelOverride?: string;
};

type RechartsAxisLabel = {
  value: string;
  position: "insideBottom" | "insideLeft";
  offset?: number;
  angle?: number;
  fill?: string;
};

type RechartsAxisLabelsResult = {
  hasXLabel: boolean;
  hasYLabel: boolean;
  margin: { top: number; right: number; bottom: number; left: number };
  xLabel: RechartsAxisLabel | undefined;
  yLabel: RechartsAxisLabel | undefined;
};

/** Computes Recharts axis label configs and matching chart margins. */
export function buildRechartsAxisLabels({
  chartStyle,
  xLabelOverride,
  yLabelOverride,
}: RechartsAxisLabelsOptions): RechartsAxisLabelsResult {
  const xLabelText = xLabelOverride ?? chartStyle?.xAxis?.label;
  const yLabelText = yLabelOverride ?? chartStyle?.yAxis?.label;
  const hasXLabel = xLabelText !== undefined && xLabelText !== "";
  const hasYLabel = yLabelText !== undefined && yLabelText !== "";

  return {
    hasXLabel,
    hasYLabel,
    margin: {
      top: 10,
      right: 10,
      bottom: hasXLabel ? 30 : 0,
      left: hasYLabel ? 10 : 0,
    },
    xLabel: hasXLabel
      ? {
          value: xLabelText,
          position: "insideBottom",
          offset: -10,
          fill: chartStyle?.xAxis?.labelColor,
        }
      : undefined,
    yLabel: hasYLabel
      ? {
          value: yLabelText,
          angle: -90,
          position: "insideLeft",
          fill: chartStyle?.yAxis?.labelColor,
        }
      : undefined,
  };
}
