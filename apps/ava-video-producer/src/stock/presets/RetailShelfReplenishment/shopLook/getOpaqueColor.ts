import { toRgba } from "@mantine/core";

/**
 * A color as it looks over another one, without letting anything through. A
 * theme may make its surfaces transparent, but a good has to hide the place
 * it stands in and the arm that carries it. An opaque color stays as the
 * theme wrote it.
 */
export function getOpaqueColor({
  color,
  behind,
}: Readonly<{ color: string; behind: string }>): string {
  const [face, ground] = [toRgba(color), toRgba(behind)];
  if (face.a >= 1) {
    return color;
  }
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = face.a * face[channel] + (1 - face.a) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
