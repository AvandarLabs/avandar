import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";

/** Gets a named theme scale step in pixels, rejecting missing steps. */
export function getFontSizeFromStep({
  fontSizes,
  step,
}: Readonly<{
  fontSizes: ResolvedVideoTheme["mantine"]["fontSizes"];
  step: string;
}>): number {
  const size = fontSizes[step];
  if (size === undefined) {
    throw new Error(`fontSizes.${step} is not a step of the type scale`);
  }
  return Number.parseFloat(size);
}
