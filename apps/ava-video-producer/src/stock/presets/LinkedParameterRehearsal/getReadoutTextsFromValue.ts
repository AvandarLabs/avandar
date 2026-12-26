/** The two values a ruler rests on, which set how its numbers are written. */
export type RestingValues = { baseline: number; trial: number };

const DECIMALS = 2;
/** From here on whole digits take more room than an exponent. */
const LARGE = 1e7;
/** Two decimals show next to nothing of values smaller than this. */
const SMALL = 0.1;

/**
 * Whether a ruler writes its moving numbers with an exponent. The resting
 * values decide it once, so the notation never changes on the way.
 */
function _hasExponent({ baseline, trial }: Readonly<RestingValues>): boolean {
  const largest = Math.max(Math.abs(baseline), Math.abs(trial));
  return largest >= LARGE || largest < SMALL;
}

/** A number without the sign that rounding leaves on zero. */
function _getUnsignedZero(text: string): string {
  return Number(text) === 0 ? text.replace(/^-/u, "") : text;
}

/**
 * The ways to write a value on its ruler, the best one first. A moving value
 * has two decimals. A settled one is the shortest text that reads back as the
 * very same number. Where that has no room it keeps two decimals, and only a
 * very large or small one takes an exponent.
 */
export function getReadoutTextsFromValue({
  value,
  isMoving,
  resting,
}: Readonly<{
  value: number;
  isMoving: boolean;
  resting: RestingValues;
}>): string[] {
  const short = [DECIMALS, 1, 0].map((digits) => {
    return _getUnsignedZero(value.toExponential(digits));
  });
  const fixed = _getUnsignedZero(value.toFixed(DECIMALS));
  if (!isMoving) {
    const isOrdinary = !_hasExponent({ baseline: value, trial: value });
    return [
      _getUnsignedZero(String(value)),
      ...(isOrdinary ? [fixed] : []),
      ...short,
    ];
  }
  return _hasExponent(resting) ? short : [fixed];
}
