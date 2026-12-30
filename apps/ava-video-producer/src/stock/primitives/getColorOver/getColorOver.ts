import { toRgba } from "@mantine/core";

/**
 * What one color looks like over another, as an opaque color. It may let some
 * of what is behind it through, by its own alpha and by an opacity. Use it to
 * find how much something stands out, because contrast needs opaque colors.
 */
export function getColorOver({
  color,
  behind,
  opacity = 1,
}: Readonly<{
  color: string;
  /** An opaque color. */
  behind: string;
  opacity?: number;
}>): string {
  const [ink, ground] = [toRgba(color), toRgba(behind)];
  const alpha = ink.a * opacity;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * ink[channel] + (1 - alpha) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
