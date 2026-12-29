import type { Input } from "./TermLimitedRevenueShare.schema";

/**
 * What a period spends, shares out and keeps, in minor units. Nothing is
 * carried over from another period.
 */
export function getPeriodAmounts({
  input,
  index,
}: Readonly<{ input: Input; index: number }>): {
  distribution: number;
  retained: number;
  /** All three parts of its bar, from the left. */
  amounts: readonly number[];
} {
  const period = input.periods[index];
  const distribution = period.distributionActive
    ? (period.receiptsMinor * input.arrangement.rateBasisPoints) / 10000
    : 0;
  const retained =
    period.receiptsMinor - period.operatingOutflowMinor - distribution;
  return {
    distribution,
    retained,
    amounts: [period.operatingOutflowMinor, distribution, retained],
  };
}
