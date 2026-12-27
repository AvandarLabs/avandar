/** A circle on the map, or the one of the key. */
export type Circle = { x: number; y: number; radius: number };

/** Where one of several equal parts of a circle starts, from the top on. */
export function getCircleEdge({
  circle: { x, y, radius },
  share,
}: Readonly<{ circle: Circle; share: number }>): string {
  const angle = 2 * Math.PI * share - Math.PI / 2;
  return `${x + Math.cos(angle) * radius} ${y + Math.sin(angle) * radius}`;
}
