import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getColorOver } from "./getColorOver";
import { DISTINCT, getContrastOver, READABLE } from "./getContrastOver";

/** From all of the theme's tint down to nothing, in equal steps. */
const SHARES = Array.from({ length: 21 }, (_, index) => {
  return 1 - index / 20;
});
/** What something keeps of a contrast that is too low without a tint too. */
const KEPT = 0.9;

/**
 * How strongly a lit row is tinted in the accent color: as the theme says, as
 * long as the names, the ring and the figure on it still stand out. A theme
 * may tint as strongly as it likes, in an accent that is close to its text.
 */
export function useBandOpacity(accent: string): number {
  const { alpha, color, text } = GraphicThemeHooks.useGraphicTokens();
  const tint = GraphicThemeHooks.useGraphicShapeScales().wash(alpha.tint);
  const bare = getColorOver({ color: color.ground, behind: color.ground });
  const marks = [
    { color: text.graphic.data.color, least: READABLE },
    { color: color.text, least: DISTINCT },
    { color: accent, least: DISTINCT },
  ].map((mark) => {
    const contrast = getContrastOver({ color: mark.color, behind: bare });
    const { least } = mark;
    return { ...mark, least: contrast < least ? KEPT * contrast : least };
  });
  const share = SHARES.find((candidate) => {
    const opacity = candidate * tint;
    const band = getColorOver({ color: accent, behind: bare, opacity });
    return marks.every(({ color: ink, least }) => {
      return getContrastOver({ color: ink, behind: band }) >= least;
    });
  });
  return (share ?? 0) * tint;
}
