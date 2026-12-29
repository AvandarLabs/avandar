import { toRgba } from "@mantine/core";

/**
 * The color of a cover that keeps the ground under words clean. A theme may let
 * its ground through, and then a cover in that color would hide nothing.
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
