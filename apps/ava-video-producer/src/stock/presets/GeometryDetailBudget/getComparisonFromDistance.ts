/** At most two decimals, without zeros at the end. */
export function getRoundedFigure(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function _getSign({
  distance,
  tolerance,
}: Readonly<{ distance: number; tolerance: number }>): string {
  if (distance === tolerance) {
    return "=";
  }
  return distance > tolerance ? ">" : "≤";
}

/**
 * A measured distance and what it says against the tolerance. The sign always
 * comes from the exact values. A distance that only looks like the tolerance
 * because it was rounded says that it is rounded.
 */
export function getComparisonFromDistance({
  distance,
  tolerance,
}: Readonly<{ distance: number; tolerance: number }>): {
  figure: string;
  verdict: string;
} {
  const [figure, limit] = [distance, tolerance].map(getRoundedFigure);
  const isLost = figure === limit && distance !== tolerance;
  return {
    figure: isLost ? `≈ ${figure}` : figure,
    verdict: `${_getSign({ distance, tolerance })} ${limit}`,
  };
}
