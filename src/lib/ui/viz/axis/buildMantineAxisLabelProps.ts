import { createElement } from "react";
import { Label } from "recharts";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { ReactNode } from "react";
import type { XAxisProps, YAxisProps } from "recharts";

type MantineAxisLabelResult = {
  chartMargin: {
    bottom: number | undefined;
    left: number | undefined;
    right: number | undefined;
  };
  xAxisProps: Omit<XAxisProps, "ref">;
  yAxisProps: Omit<YAxisProps, "ref">;
  restStyleProps: Omit<
    ChartStyleProps,
    "styles" | "xAxisLabel" | "yAxisLabel" | "xAxisProps" | "yAxisProps"
  >;
};

function _buildXAxisChildren({
  xLabelText,
  labelColor,
  fallback,
}: {
  xLabelText: string | undefined;
  labelColor: string | undefined;
  fallback: ReactNode;
}): ReactNode {
  if (xLabelText === undefined || xLabelText === "") {
    return fallback;
  }
  return createElement(Label, {
    value: xLabelText,
    position: "insideBottom",
    offset: -20,
    fontSize: 12,
    fill: labelColor,
  });
}

function _buildYAxisChildren({
  yLabelText,
  labelColor,
  fallback,
}: {
  yLabelText: string | undefined;
  labelColor: string | undefined;
  fallback: ReactNode;
}): ReactNode {
  if (yLabelText === undefined || yLabelText === "") {
    return fallback;
  }
  return createElement(Label, {
    value: yLabelText,
    position: "insideLeft",
    angle: -90,
    textAnchor: "middle",
    offset: -5,
    fontSize: 12,
    fill: labelColor,
  });
}

/**
 * Replaces Mantine's shared axis-label styling with per-axis Recharts labels
 * and reserves chart margins for whichever labels are populated.
 */
export function buildMantineAxisLabelProps(
  styleProps: ChartStyleProps,
  chartStyle: Readonly<ChartStyle> | undefined,
): MantineAxisLabelResult {
  const {
    styles: _sharedAxisLabelStyle,
    xAxisLabel: _xAxisLabel,
    yAxisLabel: _yAxisLabel,
    xAxisProps,
    yAxisProps,
    ...restStyleProps
  } = styleProps;

  const xLabelText = chartStyle?.xAxis?.label;
  const yLabelText = chartStyle?.yAxis?.label;
  const hasXLabel = xLabelText !== undefined && xLabelText !== "";
  const hasYLabel = yLabelText !== undefined && yLabelText !== "";

  return {
    chartMargin: {
      bottom: hasXLabel ? 30 : undefined,
      left: hasYLabel ? 10 : undefined,
      right: hasYLabel ? 5 : undefined,
    },
    xAxisProps: {
      ...xAxisProps,
      children: _buildXAxisChildren({
        xLabelText,
        labelColor: chartStyle?.xAxis?.labelColor,
        fallback: xAxisProps?.children,
      }),
    },
    yAxisProps: {
      ...yAxisProps,
      children: _buildYAxisChildren({
        yLabelText,
        labelColor: chartStyle?.yAxis?.labelColor,
        fallback: yAxisProps?.children,
      }),
    },
    restStyleProps,
  };
}
