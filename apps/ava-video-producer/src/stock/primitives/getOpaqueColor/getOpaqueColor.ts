import { toRgba } from "@mantine/core";
import { getColorOver } from "../getColorOver/getColorOver";

/**
 * A color as it looks over another one, without letting anything through. Use
 * it for the fill of something that has to hide what is behind it, because a
 * theme may make its surfaces transparent. An opaque color stays as the theme
 * wrote it, unless an opacity mixes it with the color behind it.
 */
export function getOpaqueColor({
  color,
  behind,
  opacity = 1,
}: Readonly<{ color: string; behind: string; opacity?: number }>): string {
  return toRgba(color).a * opacity >= 1
    ? color
    : getColorOver({ color, behind, opacity });
}
