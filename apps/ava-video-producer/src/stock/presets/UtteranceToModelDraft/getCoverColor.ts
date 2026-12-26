import { toRgba } from "@mantine/core";

/**
 * The color of a cover that hides what moves behind it. A theme may let its
 * ground through, and then a phrase would be seen under the words it passes.
 */
export function getCoverColor(ground: string): string {
  const { r, g, b, a } = toRgba(ground);
  return a < 1 ? `rgb(${[r, g, b].map(Math.round).join(", ")})` : ground;
}
