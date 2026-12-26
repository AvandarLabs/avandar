import { toRgba } from "@mantine/core";

/**
 * A color on its way from one to another. At either end it is the color of
 * the theme itself, for example the line of a box before and after its window
 * has opened.
 */
export function getMixedColor({
  from,
  to,
  share,
}: Readonly<{ from: string; to: string; share: number }>): string {
  if (share <= 0) {
    return from;
  }
  if (share >= 1) {
    return to;
  }
  const [start, end] = [toRgba(from), toRgba(to)];
  const channels = [
    ...(["r", "g", "b"] as const).map((channel) => {
      return [start[channel], end[channel]];
    }),
    [255 * start.a, 255 * end.a],
  ].map(([first, last]) => {
    const mixed = Math.round((1 - share) * first + share * last);
    return mixed.toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
