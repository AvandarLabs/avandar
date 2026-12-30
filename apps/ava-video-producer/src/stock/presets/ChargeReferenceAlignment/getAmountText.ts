import type { Input } from "./ChargeReferenceAlignment.schema";

/** An exact amount in the currency's own units, with a sign if asked for. */
export function getAmountText({
  minor,
  money: { minorUnitsPerUnit },
  isSigned = false,
}: Readonly<{
  minor: number;
  money: Input["money"];
  isSigned?: boolean;
}>): string {
  const digits = minorUnitsPerUnit === 100 ? 2 : 0;
  const text = (minor / minorUnitsPerUnit).toFixed(digits);
  return isSigned && minor > 0 ? `+${text}` : text;
}
