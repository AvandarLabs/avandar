import type { FormatNumberOptions } from "@utils/numbers/formatNumber/formatNumber.types.ts";

const DEFAULT_CURRENCY = "USD";

// Cache of Intl.NumberFormat instances keyed by a stable string of
// (locale, options).
const formatterCache: Map<string, Intl.NumberFormat> = new Map();

function _getFormatterKey({
  locale,
  options,
}: {
  locale: string | string[] | undefined;
  options: Intl.NumberFormatOptions;
}): string {
  // Remove undefined values to avoid key bloat.
  const cleanedOptions = Object.fromEntries(
    Object.entries(options).filter(([, value]) => {
      return value !== undefined;
    }),
  );
  return JSON.stringify([locale ?? "default", cleanedOptions]);
}

function _getNumberFormatter({
  locale,
  options,
}: {
  locale: string | string[] | undefined;
  options: Intl.NumberFormatOptions;
}): Intl.NumberFormat {
  const formatterKey: string = _getFormatterKey({ locale, options });
  const formatter: Intl.NumberFormat | undefined =
    formatterCache.get(formatterKey);
  if (formatter) {
    return formatter;
  }
  const newFormatter = new Intl.NumberFormat(locale, options);
  formatterCache.set(formatterKey, newFormatter);
  return newFormatter;
}

function _buildIntlNumberFormatOptions(
  options: FormatNumberOptions,
): Intl.NumberFormatOptions {
  const {
    style = "decimal",
    currency,
    currencyDisplay,
    currencySign,
    unit,
    unitDisplay,
    notation = "standard",
    compactDisplay,
    minimumFractionDigits,
    maximumFractionDigits,
    minimumIntegerDigits,
    useGrouping = true,
    roundingMode,
    trailingZeroDisplay,
    signDisplay,
  } = options;
  const baseOptions: Intl.NumberFormatOptions = {
    style,
    notation,
    compactDisplay,
    minimumFractionDigits,
    maximumFractionDigits,
    minimumIntegerDigits,
    useGrouping,
    roundingMode,
    trailingZeroDisplay,
    signDisplay,
  };
  if (style === "currency") {
    return {
      ...baseOptions,
      currency: currency ?? DEFAULT_CURRENCY,
      currencyDisplay,
      currencySign,
    };
  }
  if (style === "unit" && unit) {
    return { ...baseOptions, unit, unitDisplay };
  }
  return baseOptions;
}

/**
 * Format a number using native Intl.NumberFormat with strict, typed options.
 * Returns an empty string for NaN/±Infinity to avoid displaying invalid values
 * in the UI.
 *
 * @see {@link FormatNumberOptions} for the options that can be passed.
 */
export function formatNumber(
  num: number,
  options: FormatNumberOptions = {},
): string {
  if (!Number.isFinite(num)) {
    return "";
  }
  const formatter = _getNumberFormatter({
    locale: options.locale,
    options: _buildIntlNumberFormatOptions(options),
  });
  return formatter.format(num);
}

export type {
  FormatNumberOptions,
  SignDisplay,
} from "@utils/numbers/formatNumber/formatNumber.types.ts";
