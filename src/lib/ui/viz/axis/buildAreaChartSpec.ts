import { createElement, Fragment } from "react";
import { Area } from "recharts";
import { buildRechartsAxisLabels } from "@/lib/ui/viz/axis/buildRechartsAxisLabels";
import { X_AXIS_PADDING } from "@/lib/ui/viz/ChartConstants";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { AreaSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { ComponentProps, ReactElement } from "react";
import type { XAxisProps, YAxisProps } from "recharts";

const DEFAULT_AREA_COLOR = "var(--mantine-color-blue-6)";
const DEFAULT_AREA_FILL_OPACITY = 0.6;
const DEFAULT_AREA_STROKE_WIDTH = 2;
const DEFAULT_AREA_DOT_RADIUS = 4;
const DEFAULT_AREA_CURVE = "monotone" as const;

/** Gradient stop parameters for one area series. */
export type AreaGradientSpec = {
  id: string;
  color: string;
  topOpacity: number;
  bottomOpacity: number;
};

/** Resolved Recharts props and gradient spec for one area series. */
export type AreaSeriesRenderSpec = {
  key: string;
  gradient: AreaGradientSpec;
  areaProps: Omit<ComponentProps<typeof Area>, "ref">;
};

/** Builds per-series gradient specs and Recharts Area props. */
export function buildAreaSeriesSpecs(
  areaSeries: readonly AreaSeries[],
  gradientPrefix: string,
  sharedStackId: string | undefined,
): AreaSeriesRenderSpec[] {
  return areaSeries.map((s, idx) => {
    const color = s.color ?? DEFAULT_AREA_COLOR;
    const id = `${gradientPrefix}-${idx}`;
    const fillOpacity = s.fillOpacity ?? DEFAULT_AREA_FILL_OPACITY;
    const showDots = s.withDots ?? true;
    return {
      key: `${s.key}-area`,
      gradient: {
        id,
        color,
        topOpacity: fillOpacity * 0.4,
        bottomOpacity: fillOpacity * 0.02,
      },
      areaProps: {
        type: s.curveType ?? DEFAULT_AREA_CURVE,
        dataKey: s.key,
        name: s.label ?? s.key,
        stroke: color,
        strokeWidth: s.strokeWidth ?? DEFAULT_AREA_STROKE_WIDTH,
        fill: `url(#${id})`,
        stackId: sharedStackId,
        dot: showDots
          ? { r: DEFAULT_AREA_DOT_RADIUS, fill: color, strokeWidth: 0 }
          : false,
        activeDot: { r: 5, fill: "white", stroke: color, strokeWidth: 2 },
      },
    };
  });
}

/** Builds an SVG linearGradient element for an area series fill. */
export function createAreaGradientElement(
  gradient: AreaGradientSpec,
): ReactElement {
  return createElement(
    "linearGradient",
    { key: gradient.id, id: gradient.id, x1: "0", y1: "0", x2: "0", y2: "1" },
    createElement("stop", {
      offset: "0%",
      stopColor: gradient.color,
      stopOpacity: gradient.topOpacity,
    }),
    createElement("stop", {
      offset: "100%",
      stopColor: gradient.color,
      stopOpacity: gradient.bottomOpacity,
    }),
  );
}

/** Builds a keyed Fragment containing a Recharts Area element. */
export function createAreaSeriesElement(
  spec: AreaSeriesRenderSpec,
): ReactElement {
  return createElement(
    Fragment,
    { key: spec.key },
    createElement(Area, spec.areaProps),
  );
}

type BuildAreaAxisConfigOptions = {
  xAxisKey: string;
  tickFormatter: ((value: unknown) => string) | undefined;
  styleProps: ChartStyleProps;
  chartStyle: Readonly<ChartStyle> | undefined;
};

type ChartMargin = { top: number; right: number; bottom: number; left: number };

/** Builds Recharts margins and X/Y axis props for AreaChart. */
export function buildAreaAxisConfig(options: BuildAreaAxisConfigOptions): {
  margin: ChartMargin;
  xAxisProps: Omit<XAxisProps, "ref">;
  yAxisProps: Omit<YAxisProps, "ref">;
} {
  const labels = buildRechartsAxisLabels({ chartStyle: options.chartStyle });

  return {
    margin: labels.margin,
    xAxisProps: {
      dataKey: options.xAxisKey,
      padding: X_AXIS_PADDING,
      tickFormatter: options.tickFormatter,
      tick: { fontSize: 12, fill: "currentColor" },
      stroke: "",
      tickLine: false,
      interval: "preserveStartEnd",
      minTickGap: 5,
      ...options.styleProps.xAxisProps,
      label: labels.xLabel,
    },
    yAxisProps: {
      tick: { fontSize: 12, fill: "currentColor" },
      stroke: "",
      tickLine: false,
      ...options.styleProps.yAxisProps,
      label: labels.yLabel,
    },
  };
}
