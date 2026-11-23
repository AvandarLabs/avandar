/**
 * Shares authored circle and text columns between CohortLegend and
 * getDotMatrixTextSlots, including the next circle's painted left edge.
 */
export function getCohortLegendGeometry(index: number): Readonly<{
  circleX: number;
  radius: number;
  textX: number;
  width: number;
  followingCircleLeft: number;
}> {
  const circleX = 78 + index * 189;
  const radius = 5;
  return {
    circleX,
    radius,
    textX: circleX + 16,
    width: 189 - 16,
    followingCircleLeft: circleX + 189 - radius,
  };
}
