import type { Input } from "./TermLimitedRevenueShare.schema";

/** An amount in the author's unit, with its cents where the unit has them. */
export function formatRevenueAmount({
  amount,
  money: { minorUnitsPerUnit },
}: Readonly<{ amount: number; money: Input["money"] }>): string {
  return (amount / minorUnitsPerUnit).toFixed(
    minorUnitsPerUnit === 100 ? 2 : 0,
  );
}
