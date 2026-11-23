/**
 * Shares the authored marker, label and connector positions between
 * StateTimelineMarker and getStatusCycleTextSlots.
 */
export function getStatusTimelineGeometry(index: number): Readonly<{
  circleX: number;
  textX: number;
  connectorX: number;
}> {
  return {
    circleX: 252 + index * 230,
    textX: 268 + index * 230,
    connectorX: 352 + index * 230,
  };
}
