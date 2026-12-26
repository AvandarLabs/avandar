import { toRgba } from "@mantine/core";

/**
 * The color of a cover that hides what moves behind it. A theme may let its
 * ground through, and then a phrase would be seen under the words it passes.
 */
export function getCoverColor(ground: string): string {
  const color = toRgba(ground);
  if (color.a >= 1) {
    return ground;
  }
  const channels = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(color[channel]).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
