import { makeValueAxisTickPropsFromExtent } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { AxisStyle } from "$/models/vizs/ChartStyle.types";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";

function _makeTickProps(
  options: Partial<ValueAxisData> & {
    axisStyle?: AxisStyle;
    locale?: string;
  },
): ReturnType<typeof makeValueAxisTickPropsFromExtent> {
  return makeValueAxisTickPropsFromExtent({
    extent: { min: 0, max: 24 },
    areValuesWhole: false,
    scale: "number",
    axisStyle: undefined,
    ...options,
  });
}

function _formatTickLabels({
  values,
  ...options
}: Parameters<typeof _makeTickProps>[0] & {
  values: readonly number[];
}): string[] {
  return values.map(_makeTickProps(options).axisProps.tickFormatter);
}

/** Tick props and formatted labels for value-axis unit tests. */
export const ValueAxisTickTestFixtures = {
  /** Builds value-axis tick props from numeric defaults and test overrides. */
  makeTickProps: _makeTickProps,
  /** Formats values with the tick formatter for the test options. */
  formatTickLabels: _formatTickLabels,
};
