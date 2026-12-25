import { getDigitsFromAmount } from "./getDigitsFromAmount";

/**
 * The sum of amounts as they are written in decimal digits. Adding them as
 * binary numbers leaves traces such as 0.30000000000000004 for 0.1 + 0.2, and
 * a little more than nothing where nothing is left. Use it for every amount
 * that the graphic calculates and prints.
 */
export function getDecimalSum(amounts: readonly number[]): number {
  const parts = amounts.map(getDigitsFromAmount);
  const numDecimals = Math.max(
    0,
    ...parts.map((part) => {
      return part.numDecimals;
    }),
  );
  const sum = parts.reduce((total, part) => {
    const shift = BigInt(numDecimals - part.numDecimals);
    return total + BigInt(part.digits) * 10n ** shift;
  }, 0n);
  return Number(`${sum}e-${numDecimals}`);
}
