import { formatNumber } from "@avandar/utils";
import { makeAxisScalePropsFromBounds } from "@/lib/ui/viz/axis/makeAxisScalePropsFromBounds/makeAxisScalePropsFromBounds";
import type { AxisStyle } from "$/models/vizs/ChartStyle.types";
import type { ValueExtent } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import type { AxisScaleProps } from "@/lib/ui/viz/axis/makeAxisScalePropsFromBounds/makeAxisScalePropsFromBounds";

/** Gaps between ticks when Recharts chooses them: it aims for 5 ticks. */
const DEFAULT_TICK_GAPS = 4;

/** Largest count that gets one tick per whole number. */
const MAX_COUNT_WITH_EVERY_TICK = 3;

/** Most decimals a shortened tick such as `1.25K` may show. */
const MAX_SHORT_FORM_DECIMALS = 2;

/** Largest power of 1,000 with a short form: `T`, for a trillion. */
const MAX_THOUSANDS_POWER = 4;

/** Fraction digits `Intl.NumberFormat` accepts at most. */
const MAX_FRACTION_DIGITS = 20;

/** Where along an axis to sample labels for sizing it. */
const SAMPLE_POSITIONS = [0, 0.25, 0.5, 0.75, 1] as const;

/**
 * How a value axis reads its numbers. `"percent"` is for 100% stacked
 * charts, where the axis runs from 0 to 1.
 */
export type ValueAxisScale = "number" | "percent";

/** The data one value axis covers, as far as choosing its ticks needs it. */
export type ValueAxisData = {
  extent: ValueExtent | undefined;
  areValuesWhole: boolean;
  scale: ValueAxisScale;
};

/** Everything needed to draw and size the ticks of one value axis. */
export type ValueAxisTickProps = {
  /** Props for the Recharts axis. */
  axisProps: AxisScaleProps & {
    tickFormatter: (value: unknown) => string;
    allowDecimals?: false;
    tickCount?: number;
  };

  /** Labels about as long as the axis can show, for reserving space. */
  sampleLabels: string[];
};

type AxisRange = { low: number; high: number };

function _getAxisRange({
  extent,
  domain,
}: Readonly<{
  extent: Readonly<ValueExtent> | undefined;
  domain: AxisScaleProps["domain"];
}>): AxisRange | undefined {
  const [domainLow = "auto", domainHigh = "auto"] = domain ?? [];
  // An axis without bounds always includes zero.
  const low =
    domainLow !== "auto" ? domainLow : extent && Math.min(0, extent.min);
  const high =
    domainHigh !== "auto" ? domainHigh : extent && Math.max(0, extent.max);
  return low === undefined || high === undefined ? undefined : { low, high };
}

/**
 * Decimals needed to write a number exactly. Negative when it ends in zeros:
 * `0.125` needs 3, and `2500` needs -2.
 */
function _getExactDecimals(value: number): number {
  if (value === 0) {
    return Number.NEGATIVE_INFINITY;
  }
  const [mantissa = "", exponent = "0"] = value.toExponential().split("e");
  return (mantissa.split(".")[1]?.length ?? 0) - Number(exponent);
}

/**
 * Decimals that tell every tick apart, negative when ticks are round. Recharts
 * chooses steps with at most 2 significant figures.
 */
function _getTickDecimals({
  ticks,
  range,
}: Readonly<{
  ticks: readonly number[] | undefined;
  range: Readonly<AxisRange> | undefined;
}>): number {
  if (ticks !== undefined) {
    return Math.max(...ticks.map(_getExactDecimals));
  }
  const step =
    range === undefined ? 0 : (range.high - range.low) / DEFAULT_TICK_GAPS;
  return step > 0 ? 1 - Math.floor(Math.log10(step)) : 0;
}

function _toFractionDigits(decimals: number): number {
  return Math.min(Math.max(decimals, 0), MAX_FRACTION_DIGITS);
}

function _formatNumberTick({
  value,
  decimals,
}: Readonly<{ value: number; decimals: number }>): string {
  const abs = Math.abs(value);
  const thousandsPower =
    abs < 1000
      ? 0
      : Math.min(Math.floor(Math.log10(abs) / 3), MAX_THOUSANDS_POWER);
  const shortFormDecimals = decimals + thousandsPower * 3;
  const isShort =
    thousandsPower > 0 && shortFormDecimals <= MAX_SHORT_FORM_DECIMALS;
  return formatNumber(value, {
    ...(isShort ? { notation: "compact", compactDisplay: "short" } : {}),
    minimumFractionDigits: 0,
    maximumFractionDigits: _toFractionDigits(
      isShort ? shortFormDecimals : decimals,
    ),
  });
}

function _makeTickFormatter({
  scale,
  decimals,
}: Readonly<{
  scale: ValueAxisScale;
  decimals: number;
}>): (value: unknown) => string {
  return (value) => {
    if (typeof value !== "number") {
      return value === null || value === undefined ? "" : String(value);
    }
    // `-0` would print as "-0".
    const number = value === 0 ? 0 : value;
    return scale === "percent"
      ? formatNumber(number, {
          style: "percent",
          minimumFractionDigits: 0,
          maximumFractionDigits: _toFractionDigits(decimals - 2),
        })
      : _formatNumberTick({ value: number, decimals });
  };
}

function _getWholeNumberProps({
  extent,
  domain,
}: Readonly<{
  extent: Readonly<ValueExtent> | undefined;
  domain: AxisScaleProps["domain"];
}>): { allowDecimals: false; tickCount?: number } {
  const isSmallCount =
    domain === undefined &&
    extent !== undefined &&
    extent.min >= 0 &&
    extent.max <= MAX_COUNT_WITH_EVERY_TICK;
  return {
    allowDecimals: false,
    ...(isSmallCount ? { tickCount: Math.max(2, extent.max + 1) } : {}),
  };
}

/**
 * Chooses the ticks of a value axis: its bounds, its step, and labels with
 * only the decimals they need. Whole data gets whole ticks, unless someone
 * typed a fractional bound or interval.
 *
 * Use it for any axis that shows numbers, such as the Y axis of a bar chart
 * or both axes of a scatter chart.
 */
export function makeValueAxisTickPropsFromExtent({
  extent,
  areValuesWhole,
  scale,
  axisStyle,
}: Readonly<
  ValueAxisData & { axisStyle: Readonly<AxisStyle> | undefined }
>): ValueAxisTickProps {
  const scaleProps = makeAxisScalePropsFromBounds({ axis: axisStyle, extent });
  const { domain, ticks } = scaleProps;
  const range = _getAxisRange({ extent, domain });
  const tickFormatter = _makeTickFormatter({
    scale,
    decimals: _getTickDecimals({ ticks, range }),
  });
  const isWhole =
    scale === "number" &&
    areValuesWhole &&
    [...(domain ?? []), ...(ticks ?? [])].every((bound) => {
      return bound === "auto" || Number.isInteger(bound);
    });
  const sampleValues =
    ticks ??
    (range === undefined
      ? []
      : SAMPLE_POSITIONS.map((position) => {
          return range.low + position * (range.high - range.low);
        }));

  return {
    axisProps: {
      ...scaleProps,
      ...(isWhole ? _getWholeNumberProps({ extent, domain }) : {}),
      tickFormatter,
    },
    sampleLabels: sampleValues.map(tickFormatter),
  };
}
