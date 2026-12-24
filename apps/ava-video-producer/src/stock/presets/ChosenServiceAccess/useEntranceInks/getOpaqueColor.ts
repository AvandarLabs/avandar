import { toRgba } from "@mantine/core";

/**
 * A color as it looks once it is painted over another one. Use it to find how
 * much a line stands out when the theme or an opacity makes it transparent.
 */
export function getOpaqueColor({
  color,
  behind,
  opacity,
}: Readonly<{ color: string; behind: string; opacity: number }>): string {
  const [ink, ground] = [toRgba(color), toRgba(behind)];
  const alpha = ink.a * opacity;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * ink[channel] + (1 - alpha) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
