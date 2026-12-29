/** Values below this would be written as 0 in two decimals. */
const LEAST_WRITTEN = 0.005;

/** A length in at most two decimals, and never 0 unless it is. */
function _getTextFromLength(length: number): string {
  return String(
    Number(
      length !== 0 && length < LEAST_WRITTEN
        ? length.toPrecision(2)
        : length.toFixed(2),
    ),
  );
}

/**
 * How far a location was moved, against the most it may be moved. The sign
 * always compares the exact values. Where the written ones look the same and
 * are not, the distance is marked as rounded.
 */
export function getComparisonFromDisplacement({
  offsetX,
  offsetY,
  radiusUnits,
}: Readonly<{
  offsetX: number;
  offsetY: number;
  radiusUnits: number;
}>): string {
  const distance = Math.hypot(offsetX, offsetY);
  const [figure, bound] = [distance, radiusUnits].map(_getTextFromLength);
  if (distance === radiusUnits) {
    return `${figure} = ${bound}`;
  }
  return `${figure === bound ? "≈ " : ""}${figure} ≤ ${bound}`;
}
