import { matchLiteral } from "@avandar/utils";
import { makeTickRotationFromAngle } from "@/lib/ui/viz/axis/makeTickRotationFromAngle/makeTickRotationFromAngle";
import { makeValueAxisTickPropsFromExtent } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import {
  AXIS_TICK_CHAR_WIDTH_RATIO,
  AXIS_TICK_FONT_SIZE,
  Y_AXIS_WIDTH,
} from "@/lib/ui/viz/ChartConstants";
import { makeLegendPropsFromPosition } from "@/lib/ui/viz/legend/makeLegendPropsFromPosition/makeLegendPropsFromPosition";
import type { AxisStyle, ChartStyle } from "$/models/vizs/ChartStyle.types";
import type {
  AxisRole,
  AxisRoles,
} from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { CSSProperties } from "react";
import type {
  CartesianGridProps,
  LegendProps,
  XAxisProps,
  YAxisProps,
} from "recharts";

/** Room beside a Y axis label: its offset from the plot, plus a small gap. */
const Y_AXIS_LABEL_MARGIN = 20;

const TICK_DEFAULTS = {
  fontSize: AXIS_TICK_FONT_SIZE,
  fill: "currentColor",
} as const;
const DEFAULT_AXIS_ROLES = {
  x: "category",
  y: "value",
} as const satisfies AxisRoles;
const EMPTY_VALUE_AXIS_DATA: ValueAxisData = {
  extent: undefined,
  areValuesWhole: false,
  scale: "number",
};

type AxisPropsFromRole<TProps> = Record<AxisRole, () => TProps>;

type BuildXAxisPropsParams = {
  xAxisStyle: Readonly<AxisStyle> | undefined;
  baseXAxisProps: Readonly<Omit<XAxisProps, "ref">> | undefined;
  xAxisLayoutProps: Readonly<Omit<XAxisProps, "ref">> | undefined;
  xAxisData: Readonly<ValueAxisData>;
  role: AxisRole;
};

function _buildValueXAxisProps({
  xAxisStyle,
  xAxisData,
}: Readonly<{
  xAxisStyle: Readonly<AxisStyle> | undefined;
  xAxisData: Readonly<ValueAxisData>;
}>): Omit<XAxisProps, "ref"> {
  const { axisProps, sampleLabels } = makeValueAxisTickPropsFromExtent({
    ...xAxisData,
    axisStyle: xAxisStyle,
  });
  const { tick: rotatedTick, ...rotation } = makeTickRotationFromAngle({
    angle: xAxisStyle?.tickAngle,
    tickLabels: sampleLabels,
    fontSize: AXIS_TICK_FONT_SIZE,
  });
  return {
    ...axisProps,
    ...rotation,
    ...(rotatedTick !== undefined
      ? {
          tick: {
            ...TICK_DEFAULTS,
            fill: xAxisStyle?.tickColor ?? TICK_DEFAULTS.fill,
            ...rotatedTick,
          },
        }
      : {}),
  };
}

function _buildXAxisProps({
  xAxisStyle,
  baseXAxisProps,
  xAxisLayoutProps,
  xAxisData,
  role,
}: Readonly<BuildXAxisPropsParams>): Omit<XAxisProps, "ref"> {
  const roleProps = matchLiteral(role, {
    category: () => {
      return { ...xAxisLayoutProps };
    },
    value: () => {
      return _buildValueXAxisProps({ xAxisStyle, xAxisData });
    },
  } satisfies AxisPropsFromRole<Omit<XAxisProps, "ref">>);

  return {
    ...baseXAxisProps,
    ...(xAxisStyle?.tickColor !== undefined
      ? { tick: { ...TICK_DEFAULTS, fill: xAxisStyle.tickColor } }
      : {}),
    ...roleProps,
  };
}

function _getYAxisWidth(labels: readonly string[]): number {
  const longestLabelChars = Math.max(
    0,
    ...labels.map((label) => {
      return label.length;
    }),
  );
  return Math.max(
    Y_AXIS_WIDTH,
    Math.ceil(
      longestLabelChars * AXIS_TICK_FONT_SIZE * AXIS_TICK_CHAR_WIDTH_RATIO,
    ) + Y_AXIS_LABEL_MARGIN,
  );
}

function _buildYAxisProps({
  yAxisStyle,
  yAxisData,
  role,
}: Readonly<{
  yAxisStyle: Readonly<AxisStyle> | undefined;
  yAxisData: Readonly<ValueAxisData>;
  role: AxisRole;
}>): Omit<YAxisProps, "ref"> {
  const roleProps = matchLiteral(role, {
    category: () => {
      return { width: Y_AXIS_WIDTH };
    },
    value: () => {
      const { axisProps, sampleLabels } = makeValueAxisTickPropsFromExtent({
        ...yAxisData,
        axisStyle: yAxisStyle,
      });
      return { ...axisProps, width: _getYAxisWidth(sampleLabels) };
    },
  } satisfies AxisPropsFromRole<Omit<YAxisProps, "ref">>);

  return {
    ...(yAxisStyle?.tickColor !== undefined
      ? { tick: { ...TICK_DEFAULTS, fill: yAxisStyle.tickColor } }
      : {}),
    ...roleProps,
  };
}

/** Mantine and Recharts props produced from a chart style. */
export type ChartStyleProps = {
  withXAxis?: boolean;
  withYAxis?: boolean;
  xAxisProps?: Omit<XAxisProps, "ref">;
  yAxisProps?: Omit<YAxisProps, "ref">;
  gridProps?: Omit<CartesianGridProps, "ref">;
  gridColor?: string;
  legendProps?: Omit<LegendProps, "ref">;
  xAxisLabel?: string;
  yAxisLabel?: string;
  styles?: Partial<Record<string, CSSProperties>>;
};

/** Inputs used to resolve chart-specific style props. */
export type ApplyChartStyleOptions = {
  style?: Readonly<ChartStyle>;

  /** X axis props to start from. The chart style overrides them. */
  baseXAxisProps?: Readonly<Omit<XAxisProps, "ref">>;

  /** How a category X axis lays out its labels. Ignored on a value X axis. */
  xAxisLayoutProps?: Readonly<Omit<XAxisProps, "ref">>;

  /** The values on the X axis. Ignored on a category X axis. */
  xAxisData?: Readonly<ValueAxisData>;

  /** The values on the Y axis. */
  yAxisData?: Readonly<ValueAxisData>;
  axisRoles?: Readonly<AxisRoles>;
};

function _buildGridProps(
  gridStyle: Readonly<NonNullable<ChartStyle["grid"]>> | undefined,
): Pick<ChartStyleProps, "gridProps" | "gridColor"> {
  const gridProps: Omit<CartesianGridProps, "ref"> = {
    horizontal: gridStyle?.horizontal ?? true,
    vertical: gridStyle?.vertical ?? false,
    strokeDasharray: "5 5",
    ...(gridStyle?.color !== undefined ? { stroke: gridStyle.color } : {}),
  };
  return { gridProps, gridColor: gridStyle?.color };
}

function _buildAxisLabels({
  xAxisStyle,
  yAxisStyle,
}: Readonly<{
  xAxisStyle: Readonly<AxisStyle> | undefined;
  yAxisStyle: Readonly<AxisStyle> | undefined;
}>): Pick<ChartStyleProps, "xAxisLabel" | "yAxisLabel" | "styles"> {
  const xAxisLabel =
    xAxisStyle?.label !== undefined && xAxisStyle.label !== ""
      ? xAxisStyle.label
      : undefined;
  const yAxisLabel =
    yAxisStyle?.label !== undefined && yAxisStyle.label !== ""
      ? yAxisStyle.label
      : undefined;
  const axisLabelColor = xAxisStyle?.labelColor ?? yAxisStyle?.labelColor;
  const styles =
    axisLabelColor !== undefined
      ? { axisLabel: { fill: axisLabelColor } }
      : undefined;
  return { xAxisLabel, yAxisLabel, styles };
}

/**
 * Translates a {@link ChartStyle} into the Mantine and Recharts props for
 * the five cartesian charts: bar, line, area, scatter, and bubble. Each one
 * reaches this through its own `use*ChartStyleProps` hook, which supplies the
 * axis values and label layout this cannot derive on its own.
 *
 * Not for radar, pie, or funnel. Every field it produces (`withXAxis`,
 * `xAxisProps`, `yAxisProps`, grid, axis labels) describes an x/y plot, and
 * those three have no cartesian axes. Radar shares the one piece that
 * does apply to it through `makeLegendPropsFromPosition`.
 */
export function applyChartStyle(
  options: Readonly<ApplyChartStyleOptions> = {},
): ChartStyleProps {
  const {
    style,
    baseXAxisProps,
    xAxisLayoutProps,
    xAxisData = EMPTY_VALUE_AXIS_DATA,
    yAxisData = EMPTY_VALUE_AXIS_DATA,
    axisRoles = DEFAULT_AXIS_ROLES,
  } = options;
  const xAxisStyle = style?.xAxis;
  const yAxisStyle = style?.yAxis;

  return {
    withXAxis: !(xAxisStyle?.hide ?? false),
    withYAxis: !(yAxisStyle?.hide ?? false),
    xAxisProps: _buildXAxisProps({
      xAxisStyle,
      baseXAxisProps,
      xAxisLayoutProps,
      xAxisData,
      role: axisRoles.x,
    }),
    yAxisProps: _buildYAxisProps({
      yAxisStyle,
      yAxisData,
      role: axisRoles.y,
    }),
    ..._buildGridProps(style?.grid),
    legendProps: makeLegendPropsFromPosition(style?.legend?.position),
    ..._buildAxisLabels({ xAxisStyle, yAxisStyle }),
  };
}
