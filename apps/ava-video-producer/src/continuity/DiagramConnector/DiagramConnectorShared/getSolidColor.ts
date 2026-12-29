import { toRgba } from "@mantine/core";

/**
 * A theme color as it is with nothing shining through. A theme may name a
 * see-through one, but a still picture and its signal stand on the interface,
 * which must not show through their words, their edges or their line.
 */
export function getSolidColor(color: string): string {
  const { r, g, b } = toRgba(color);
  const channels = [r, g, b].map((channel) => {
    return Math.round(channel).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
