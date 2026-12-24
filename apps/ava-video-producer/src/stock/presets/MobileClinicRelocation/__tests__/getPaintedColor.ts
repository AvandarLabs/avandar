import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** One color over another, either of which may be see-through. */
export function getMixedColor({
  over,
  under,
  opacity = 1,
}: Readonly<{ over: string; under: string; opacity?: number }>): string {
  const [ink, behind] = [toRgba(over), toRgba(under)];
  const alpha = ink.a * opacity;
  const [r, g, b] = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(alpha * ink[channel] + (1 - alpha) * behind[channel]);
  });
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * What one point of a frame looks like once some ink is on the ground, in the
 * order it was painted in. Give it the ink that is under a text to know what
 * the text is read on.
 */
export function getPaintedColor({
  ink,
  ground,
  x,
  y,
}: Readonly<{
  ink: readonly Ink[];
  ground: string;
  x: number;
  y: number;
}>): string {
  const solid = getMixedColor({ over: ground, under: ground });
  return ink
    .filter(({ left, right, top, bottom }) => {
      return x >= left && x <= right && y >= top && y <= bottom;
    })
    .reduce((under, { color, opacity }) => {
      return getMixedColor({ over: color, under, opacity });
    }, solid);
}

/** The contrast of a color that may be see-through with what is behind it. */
export function getContrastOn({
  color,
  behind,
}: Readonly<{ color: string; behind: string }>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: getMixedColor({ over: color, under: behind }),
    background: behind,
  });
}
