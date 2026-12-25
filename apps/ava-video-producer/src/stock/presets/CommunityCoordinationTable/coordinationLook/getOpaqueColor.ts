import { toRgba } from "@mantine/core";

/**
 * Finds a color as it looks over another one, with nothing showing through. An
 * opaque color stays as the theme wrote it, unless a share mixes it with the
 * color behind it.
 */
export function getOpaqueColor({
  color,
  behind,
  share = 1,
}: Readonly<{ color: string; behind: string; share?: number }>): string {
  const [face, ground] = [toRgba(color), toRgba(behind)];
  const alpha = face.a * share;
  if (alpha >= 1) {
    return color;
  }
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * face[channel] + (1 - alpha) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
