/** An amount as whole digits and how many of them are decimals. */
export function getDigitsFromAmount(amount: number): {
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
