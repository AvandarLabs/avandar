import { useMemo } from "react";
import { X_AXIS_PADDING } from "@/lib/ui/viz/ChartConstants";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import type { FormattableTimezone } from "@avandar/utils";
import type { XAxisProps } from "recharts";

type DateAxisFormattersOptions = {
  dateColumns?: ReadonlySet<string>;
  xAxisKey: string;
  dateFormat: string;
  timezone?: FormattableTimezone;
};

type DateAxisFormattersResult = {
  tickFormatter: ((value: unknown) => string) | undefined;
  labelFormatter: ((label: unknown) => string) | undefined;
  baseXAxisProps: Omit<XAxisProps, "ref">;
  tooltipProps: { labelFormatter: (label: unknown) => string } | undefined;
};

/** Builds memoized date tick and tooltip label formatters for XY charts. */
export function useDateAxisFormatters({
  dateColumns,
  xAxisKey,
  dateFormat,
  timezone,
}: DateAxisFormattersOptions): DateAxisFormattersResult {
  const isDateAxis = dateColumns?.has(xAxisKey) ?? false;

  const formatDateValue = useMemo(() => {
    if (!isDateAxis) {
      return undefined;
    }
    return (value: unknown): string => {
      return formatQueryResultDate(value, { format: dateFormat, timezone });
    };
  }, [isDateAxis, dateFormat, timezone]);

  const baseXAxisProps = useMemo((): Omit<XAxisProps, "ref"> => {
    if (formatDateValue === undefined) {
      return { padding: X_AXIS_PADDING };
    }
    return {
      padding: X_AXIS_PADDING,
      tickFormatter: formatDateValue,
    };
  }, [formatDateValue]);

  const tooltipProps = useMemo(() => {
    if (formatDateValue === undefined) {
      return undefined;
    }
    return { labelFormatter: formatDateValue };
  }, [formatDateValue]);

  return {
    tickFormatter: formatDateValue,
    labelFormatter: formatDateValue,
    baseXAxisProps,
    tooltipProps,
  };
}
