import type { Box } from "./getMapBoxFromRect";

/**
 * The box that is left when all four sides move inward alike. Two sides that
 * meet stop there, and then nothing is left.
 */
export function getInnerBox({
  box: { x, y, width, height },
  distance,
}: Readonly<{ box: Box; distance: number }>): Box | undefined {
  const across = Math.min(distance, width / 2);
  const down = Math.min(distance, height / 2);
  const inner = {
    x: x + across,
    y: y + down,
    width: width - 2 * across,
    height: height - 2 * down,
  };
  return inner.width > 0 && inner.height > 0 ? inner : undefined;
}
