import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import type { ResolvedFill } from "../../../../videoTheme/videoTheme.types";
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

/** What a ground that lets something through may stand on. */
const BACKDROPS = ["#000000", "#ffffff"];

/**
 * The colors the ground may have at one point, by what is behind it. There is
 * only one unless the fill of the ground lets something through.
 */
export function getGroundColorsAt({
  fill,
  x,
  y,
}: Readonly<{ fill: ResolvedFill; x: number; y: number }>): string[] {
  const colors = BACKDROPS.map((under) => {
    if (fill.type === "solid") {
      return getMixedColor({ over: fill.color, under });
    }
    const [from, to] = [fill.from, fill.to].map((over) => {
      return getMixedColor({ over, under });
    });
    // The gradient runs from left to right, turned around the middle of a
    // picture whose sides both have the length 1.
    const turn = ((fill.deg - 90) * Math.PI) / 180;
    const [across, down] = [x / 960 - 0.5, y / 600 - 0.5];
    const along = 0.5 + across * Math.cos(turn) + down * Math.sin(turn);
    const opacity = Math.min(1, Math.max(0, along));
    return getMixedColor({ over: to, under: from, opacity });
  });
  return [...new Set(colors)];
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
