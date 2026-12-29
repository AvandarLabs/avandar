import { formatNumber } from "@avandar/utils";

/** Fraction digits `Intl.NumberFormat` accepts at most. */
const MAX_FRACTION_DIGITS = 20;

/** Significant figures shown for a fraction between -1 and 1. */
const SMALL_FRACTION_SIG_FIGS = 3;

function _getFractionDigits(value: number): number {
  const abs = Math.abs(value);
  if (Number.isInteger(value) || abs >= 1_000_000) {
    return 0;
  }
  if (abs >= 1) {
    return 2;
  }
  const magnitude = Math.floor(Math.log10(abs));
  return Math.min(SMALL_FRACTION_SIG_FIGS - 1 - magnitude, MAX_FRACTION_DIGITS);
}

/**
 * Formats a value for a chart's tooltip, slice label, or step label, for
 * example the number shown when someone hovers a bar. Axis ticks have their
 * own formatter, because their decimals depend on the whole axis. The rules:
 *
 * - A whole number shows no decimals (`1,234`).
 * - A fraction below 1 shows 3 significant figures (`0.00123`).
 * - A fraction from 1 up to a million shows 2 decimals (`42.50`).
 * - A fraction of a million or more shows no decimals (`1,234,568`).
 */
export function formatChartNumber(value: unknown): string {
  if (typeof value !== "number") {
    return value === null || value === undefined ? "" : String(value);
  }
  if (!Number.isFinite(value)) {
    return "";
  }

  const fractionDigits = _getFractionDigits(value);
  // `-0` would print as "-0".
  return formatNumber(value === 0 ? 0 : value, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}
