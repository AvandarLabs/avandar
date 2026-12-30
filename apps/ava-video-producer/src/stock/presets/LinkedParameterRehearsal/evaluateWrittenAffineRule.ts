import { getDigitsFromAmount } from "../../numeric/getDigitsFromAmount";

/**
 * The result of an affine rule as a person works it out from the numbers as
 * they are written, rounded once to the nearest number. Binary arithmetic
 * leaves traces instead, such as 0.30000000000000004 for 3 × 0.1. Read by
 * `getOutputValuesFromSource` for the values an output rests on.
 */
export function evaluateWrittenAffineRule({
  source,
  multiplier,
  offset,
}: Readonly<{ source: number; multiplier: number; offset: number }>): number {
  const [factor, amount, added] = [multiplier, source, offset].map(
    getDigitsFromAmount,
  );
  const productDecimals = factor.numDecimals + amount.numDecimals;
  const numDecimals = Math.max(productDecimals, added.numDecimals);
  const product =
    BigInt(factor.digits) *
    BigInt(amount.digits) *
    10n ** BigInt(numDecimals - productDecimals);
  const sum =
    product +
    BigInt(added.digits) * 10n ** BigInt(numDecimals - added.numDecimals);
  return Number(`${sum}e${-numDecimals}`);
}
