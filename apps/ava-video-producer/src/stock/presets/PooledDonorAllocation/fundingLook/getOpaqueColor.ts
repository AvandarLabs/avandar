import { toRgba } from "@mantine/core";

/**
 * A color as it looks over another one, without letting anything through. A
 * theme may make its surfaces transparent, but a credit that passes another
 * thing has to hide it, or its mark cannot be read. An opaque color stays as
 * the theme wrote it, unless an opacity mixes it with the color behind it.
 */
export function getOpaqueColor({
  color,
  behind,
  opacity = 1,
}: Readonly<{ color: string; behind: string; opacity?: number }>): string {
  const [face, ground] = [toRgba(color), toRgba(behind)];
  const alpha = face.a * opacity;
  if (alpha >= 1) {
    return color;
  }
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * face[channel] + (1 - alpha) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
