/**
 * Authored premise strip and support coordinates, shared by layout and
 * drawing.
 */
export function getArgumentGeometry(
  index: number,
  count: number,
): Readonly<{ slotWidth: number; x: number; center: number }> {
  const slotWidth = 900 / count;
  const x = 30 + index * slotWidth;
  return { slotWidth, x, center: x + slotWidth / 2 };
}
