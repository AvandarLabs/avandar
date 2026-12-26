import { toRgba } from "@mantine/core";

/** The opaque color an ink at some strength makes over an opaque one. */
export function getColorOver({
  color,
  opacity = 1,
  behind,
}: Readonly<{ color: string; opacity?: number; behind: string }>): string {
  const [ink, ground] = [toRgba(color), toRgba(behind)];
  const alpha = ink.a * opacity;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * ink[channel] + (1 - alpha) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
