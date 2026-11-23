/**
 * Shared tile geometry for ClassZone, ZoneLabels, ZoneSurface and
 * getChoroplethClassBreaksTextSlots.
 */
export function getClassZonePositionFromIndex(
  index: number,
): Readonly<{ x: number; y: number; width: number; height: number }> {
  return {
    x: 48 + (index % 3) * 152,
    y: 154 + Math.floor(index / 3) * 156,
    width: 136,
    height: 140,
  };
}
/**
 * Shared panel geometry for ClassLegendHeading and
 * getChoroplethClassBreaksTextSlots.
 */
export function getClassLegendGeometryFromIndex(
  index: number,
): Readonly<{ x: number; y: number; width: number; height: number }> {
  return { x: 542, y: 130 + index * 224, width: 370, height: 216 };
}
