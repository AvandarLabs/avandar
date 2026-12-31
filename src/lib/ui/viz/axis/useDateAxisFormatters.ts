import { useLingui } from "@lingui/react";
import { useMemo } from "react";
import { makeDateAxisFormattersFromValues } from "@/lib/ui/viz/axis/dateAxis/makeDateAxisFormattersFromValues/makeDateAxisFormattersFromValues";
import { X_AXIS_PADDING } from "@/lib/ui/viz/ChartConstants";
import type { UnknownDataFrame } from "@avandar/utils";
import type { XAxisProps } from "recharts";

type DateAxisFormattersResult = {
  tickFormatter: ((value: unknown) => string) | undefined;
  labelFormatter: ((label: unknown) => string) | undefined;
  baseXAxisProps: Omit<XAxisProps, "ref">;
  tooltipProps: { labelFormatter: (label: unknown) => string } | undefined;
};

/**
 * Builds the X axis and tooltip labels of an XY chart whose X column holds
 * dates, in the language the app is shown in. The formatters are undefined
 * for any other column, which then shows its values as they are.
 */
export function useDateAxisFormatters({
  data,
  dateColumns,
  xAxisKey,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  dateColumns: ReadonlySet<string> | undefined;
  xAxisKey: string;
}>): DateAxisFormattersResult {
  const { i18n } = useLingui();
  const { locale } = i18n;
  const isDateColumn = dateColumns?.has(xAxisKey) ?? false;

  return useMemo(() => {
    const formatters = isDateColumn
      ? makeDateAxisFormattersFromValues({
          values: data.map((row) => {
            return row[xAxisKey];
          }),
          locale,
        })
      : undefined;
    if (formatters === undefined) {
      return {
        tickFormatter: undefined,
        labelFormatter: undefined,
        baseXAxisProps: { padding: X_AXIS_PADDING },
        tooltipProps: undefined,
      };
    }
    const { formatTick, formatTooltip } = formatters;
    return {
      tickFormatter: formatTick,
      labelFormatter: formatTooltip,
      baseXAxisProps: { padding: X_AXIS_PADDING, tickFormatter: formatTick },
      tooltipProps: { labelFormatter: formatTooltip },
    };
  }, [data, isDateColumn, locale, xAxisKey]);
}
