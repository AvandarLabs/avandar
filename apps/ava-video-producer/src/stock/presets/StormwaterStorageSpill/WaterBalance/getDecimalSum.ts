/** An amount as whole digits and how many of them are decimals. */
function _getDigitsFromAmount(amount: number): {
  digits: string;
  numDecimals: number;
} {
  const [mantissa, exponent] = amount.toExponential().split("e");
  const [whole, decimals = ""] = mantissa.split(".");
  return {
    digits: whole + decimals,
    numDecimals: decimals.length - Number(exponent),
  };
}

/**
 * The sum of amounts as they are written in decimal digits. Adding them as
 * binary numbers leaves traces such as 0.010000000000005116 for 110.01 less
 * 110, and a little more than nothing where nothing is left. Use it for every
 * amount that the graphic calculates and prints.
 */
export function getDecimalSum(amounts: readonly number[]): number {
  const parts = amounts.map(_getDigitsFromAmount);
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
