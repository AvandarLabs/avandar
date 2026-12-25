/** An amount as whole digits and how many of them are decimals. */
function _getDigitsFromAmount(amount: number): {
  digits: bigint;
  numDecimals: number;
} {
  const [mantissa, exponent] = amount.toExponential().split("e");
  const [whole, decimals = ""] = mantissa.split(".");
  return {
    digits: BigInt(whole + decimals),
    numDecimals: decimals.length - Number(exponent),
  };
}

/**
 * How far two distances are apart, as they are written in decimal digits.
 * Subtracting them as binary numbers leaves traces such as
 * 0.10000000000000142 between 35.6 and 35.5. Use it for every difference that
 * the graphic prints.
 */
export function getDecimalDifference(first: number, second: number): number {
  const parts = [first, second].map(_getDigitsFromAmount);
  const numDecimals = Math.max(
    0,
    ...parts.map((part) => {
      return part.numDecimals;
    }),
  );
  const [one, other] = parts.map((part) => {
    return part.digits * 10n ** BigInt(numDecimals - part.numDecimals);
  });
  const difference = one > other ? one - other : other - one;
  return Number(`${difference}e-${numDecimals}`);
}
