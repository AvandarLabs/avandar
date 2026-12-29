import { getDigitsFromAmount } from "../../numeric/getDigitsFromAmount";

/**
 * The product of amounts as they are written in decimal digits, without the
 * traces that binary numbers leave. Use it for the area of the strip.
 */
export function getDecimalProduct(amounts: readonly number[]): number {
  const parts = amounts.map(getDigitsFromAmount);
  const product = parts.reduce((total, { digits }) => {
    return total * BigInt(digits);
  }, 1n);
  const numDecimals = parts.reduce((total, part) => {
    return total + part.numDecimals;
  }, 0);
  return Number(`${product}e${-numDecimals}`);
}
