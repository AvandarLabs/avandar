import { formatNumber } from "@avandar/utils";
import { makeAxisScalePropsFromBounds } from "@/lib/ui/viz/axis/makeAxisScalePropsFromBounds/makeAxisScalePropsFromBounds";
import type { AxisStyle } from "$/models/vizs/ChartStyle.types";
import type { ValueExtent } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import type { AxisScaleProps } from "@/lib/ui/viz/axis/makeAxisScalePropsFromBounds/makeAxisScalePropsFromBounds";

/** Gaps between ticks when Recharts chooses them: it aims for 5 ticks. */
const DEFAULT_TICK_GAPS = 4;

/** Largest count that gets one tick per whole number. */
const MAX_COUNT_WITH_EVERY_TICK = 3;

/** Most decimals a shortened tick in thousands such as `1.25K` may show. */
const MAX_THOUSANDS_SHORT_DECIMALS = 2;

/** Most decimals a shortened tick from a million up such as `1.235M` shows. */
const MAX_LARGE_SHORT_DECIMALS = 3;

/** Most exact decimals kept verbatim for a data-derived explicit-tick start. */
const MAX_EXACT_DERIVED_START_DECIMALS = 3;

/** Largest power of 1,000 with a short form: `T`, for a trillion. */
const MAX_THOUSANDS_POWER = 4;

/** Fraction digits `Intl.NumberFormat` accepts at most. */
const MAX_FRACTION_DIGITS = 20;

/** Where along an axis to sample labels for sizing it. */
const SAMPLE_POSITIONS = [0, 0.25, 0.5, 0.75, 1] as const;

const compactUnitProbes = new Map<string | undefined, Intl.NumberFormat>();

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
  isStacked?: boolean;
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

function _finiteOrUndefined(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

function _getAxisRange({
  extent,
  domain,
  isStacked,
}: Readonly<{
  extent: Readonly<ValueExtent> | undefined;
  domain: AxisScaleProps["domain"];
  isStacked: boolean;
}>): AxisRange | undefined {
  const [domainLow = "auto", domainHigh = "auto"] = domain ?? [];
  // Unstacked all-negative axes keep extent.max as the upper bound; stacked
  // axes include zero as the stack baseline.
  const low =
    domainLow !== "auto" ? domainLow : extent && Math.min(0, extent.min);
  const high =
    domainHigh !== "auto"
      ? domainHigh
      : extent && (isStacked ? Math.max(0, extent.max) : extent.max);
  return low === undefined || high === undefined ? undefined : { low, high };
}

/**
 * Decimals needed to write a number exactly. Negative when it ends in zeros:
 * `0.125` needs 3, and `2500` needs -2.
 */
function _getExactDecimals(value: number): number {
  if (value === 0 || !Number.isFinite(value)) {
    return Number.NEGATIVE_INFINITY;
  }
  const [mantissa = "", exponent = "0"] = value.toExponential().split("e");
  return (mantissa.split(".")[1]?.length ?? 0) - Number(exponent);
}

function _getStepDecimals(step: number): number {
  return step > 0 ? 1 - Math.floor(Math.log10(step)) : 0;
}

function _getBoundDecimals({
  value,
  isExplicit,
  derivedCap,
  maxExactDerivedDecimals,
}: Readonly<{
  value: number | undefined;
  isExplicit: boolean;
  derivedCap: number;
  maxExactDerivedDecimals?: number;
}>): number {
  if (value === undefined) {
    return Number.NEGATIVE_INFINITY;
  }
  const exact = _getExactDecimals(value);
  if (
    isExplicit ||
    (maxExactDerivedDecimals !== undefined && exact <= maxExactDerivedDecimals)
  ) {
    return exact;
  }
  return Math.min(exact, derivedCap);
}

function _getStepDecimalsFromRange(
  range: Readonly<AxisRange> | undefined,
): number {
  const span = range === undefined ? 0 : range.high - range.low;
  const singleAbs = range === undefined ? 0 : Math.abs(range.low);
  if (span > 0) {
    return _getStepDecimals(span / DEFAULT_TICK_GAPS);
  }
  return singleAbs > 0 && singleAbs < 1
    ? -Math.floor(Math.log10(singleAbs))
    : 0;
}

/**
 * Decimals that tell every tick apart, negative when ticks are round. Recharts
 * chooses steps with at most 2 significant figures.
 */
function _getTickDecimals({
  ticks,
  domain,
  range,
  axisStyle,
}: Readonly<{
  ticks: readonly number[] | undefined;
  domain: AxisScaleProps["domain"];
  range: Readonly<AxisRange> | undefined;
  axisStyle: Readonly<AxisStyle> | undefined;
}>): number {
  const explicitMin = _finiteOrUndefined(axisStyle?.min);
  const explicitMax = _finiteOrUndefined(axisStyle?.max);
  const rawInterval = _finiteOrUndefined(axisStyle?.tickInterval);
  const explicitInterval =
    rawInterval !== undefined && rawInterval > 0 ? rawInterval : undefined;

  if (ticks !== undefined && explicitInterval !== undefined) {
    const startDecimals = _getBoundDecimals({
      value: ticks[0],
      isExplicit: explicitMin !== undefined,
      derivedCap: _getStepDecimals(explicitInterval) + 1,
      maxExactDerivedDecimals: MAX_EXACT_DERIVED_START_DECIMALS,
    });
    return Math.max(_getExactDecimals(explicitInterval), startDecimals);
  }

  const stepDecimals = _getStepDecimalsFromRange(range);
  if (domain === undefined) {
    return stepDecimals;
  }

  const lowDecimals = _getBoundDecimals({
    value: explicitMin ?? range?.low,
    isExplicit: explicitMin !== undefined,
    derivedCap: stepDecimals + 1,
  });
  const highDecimals = _getBoundDecimals({
    value: explicitMax ?? range?.high,
    isExplicit: explicitMax !== undefined,
    derivedCap: stepDecimals + 1,
  });
  return Math.max(stepDecimals, lowDecimals, highDecimals);
}

function _toFractionDigits(decimals: number): number {
  return Math.min(Math.max(decimals, 0), MAX_FRACTION_DIGITS);
}

function _getThousandsPower(value: number): number {
  const abs = Math.abs(value);
  return abs < 1000
    ? 0
    : Math.min(Math.floor(Math.log10(abs) / 3), MAX_THOUSANDS_POWER);
}

function _canFormatShort({
  value,
  decimals,
}: Readonly<{ value: number; decimals: number }>): boolean {
  const thousandsPower = _getThousandsPower(value);
  if (thousandsPower === 0) {
    return true;
  }
  const maxShortDecimals =
    thousandsPower > 1
      ? MAX_LARGE_SHORT_DECIMALS
      : MAX_THOUSANDS_SHORT_DECIMALS;
  return decimals + thousandsPower * 3 <= maxShortDecimals;
}

function _formatNumberTick({
  value,
  decimals,
  allowCompact,
  locale,
}: Readonly<{
  value: number;
  decimals: number;
  allowCompact: boolean;
  locale: string | undefined;
}>): string {
  const thousandsPower = _getThousandsPower(value);
  const isShort =
    allowCompact && thousandsPower > 0 && _canFormatShort({ value, decimals });
  let fractionDigits = decimals;
  if (isShort && Number.isFinite(value)) {
    const exponent = Number(value.toExponential().split("e")[1]);
    const options = { notation: "compact", useGrouping: false } as const;
    const probe =
      compactUnitProbes.get(locale) ?? new Intl.NumberFormat(locale, options);
    compactUnitProbes.set(locale, probe);
    const integer = probe.formatToParts(10 ** exponent).find((part) => {
      return part.type === "integer";
    });
    // A power of ten has exponent + 1 digits before shortening.
    fractionDigits += integer ? exponent + 1 - [...integer.value].length : 0;
  }
  return formatNumber(value, {
    ...(locale !== undefined ? { locale } : {}),
    ...(isShort ? { notation: "compact", compactDisplay: "short" } : {}),
    signDisplay: "negative",
    minimumFractionDigits: 0,
    maximumFractionDigits: _toFractionDigits(fractionDigits),
  });
}

function _shouldAllowCompact({
  sampleValues,
  decimals,
  locale,
}: Readonly<{
  sampleValues: readonly number[];
  decimals: number;
  locale: string | undefined;
}>): boolean {
  const uniqueValues = [...new Set(sampleValues)];
  if (uniqueValues.length === 0) {
    return true;
  }
  const maxAbs = uniqueValues.reduce((largest, value) => {
    return Math.max(largest, Math.abs(value));
  }, 0);
  if (!_canFormatShort({ value: maxAbs, decimals })) {
    return false;
  }
  if (uniqueValues.length < 2) {
    return true;
  }
  const compactLabels = uniqueValues.map((value) => {
    return _formatNumberTick({
      value,
      decimals,
      allowCompact: true,
      locale,
    });
  });
  return new Set(compactLabels).size === uniqueValues.length;
}

function _makeTickFormatter({
  scale,
  decimals,
  allowCompact,
  locale,
}: Readonly<{
  scale: ValueAxisScale;
  decimals: number;
  allowCompact: boolean;
  locale: string | undefined;
}>): (value: unknown) => string {
  return (value) => {
    if (typeof value !== "number") {
      return value === null || value === undefined ? "" : String(value);
    }
    // `-0` would print as "-0".
    const number = value === 0 ? 0 : value;
    return scale === "percent"
      ? formatNumber(number, {
          ...(locale !== undefined ? { locale } : {}),
          style: "percent",
          signDisplay: "negative",
          minimumFractionDigits: 0,
          maximumFractionDigits: _toFractionDigits(decimals - 2),
        })
      : _formatNumberTick({ value: number, decimals, allowCompact, locale });
  };
}

function _getSampleValues({
  ticks,
  range,
}: Readonly<{
  ticks: AxisScaleProps["ticks"];
  range: Readonly<AxisRange> | undefined;
}>): number[] {
  if (ticks !== undefined) {
    return ticks;
  }
  if (range === undefined) {
    return [];
  }
  return SAMPLE_POSITIONS.map((position) => {
    return range.low + position * (range.high - range.low);
  });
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
  isStacked = false,
  axisStyle,
  locale,
}: Readonly<
  ValueAxisData & {
    axisStyle: Readonly<AxisStyle> | undefined;
    locale?: string;
  }
>): ValueAxisTickProps {
  const scaleProps = makeAxisScalePropsFromBounds({ axis: axisStyle, extent });
  const { domain, ticks } = scaleProps;
  const range = _getAxisRange({ extent, domain, isStacked });
  const decimals = _getTickDecimals({ ticks, domain, range, axisStyle });
  const sampleValues = _getSampleValues({ ticks, range });
  const allowCompact =
    scale === "number" &&
    _shouldAllowCompact({ sampleValues, decimals, locale });
  const tickFormatter = _makeTickFormatter({
    scale,
    decimals,
    allowCompact,
    locale,
  });
  const isWhole =
    scale === "number" &&
    areValuesWhole &&
    [...(domain ?? []), ...(ticks ?? [])].every((bound) => {
      return bound === "auto" || Number.isInteger(bound);
    });

  return {
    axisProps: {
      ...scaleProps,
      ...(isWhole ? _getWholeNumberProps({ extent, domain }) : {}),
      tickFormatter,
    },
    sampleLabels: sampleValues.map(tickFormatter),
  };
}
