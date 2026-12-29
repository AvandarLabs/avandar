/** The most digits an amount has room for in its column. */
const NUM_DIGITS = 12;

/** An amount of area as it is written on the stage. */
export function getTextFromShadeAmount(amount: number): string {
  return String(Number(amount.toPrecision(NUM_DIGITS)));
}
