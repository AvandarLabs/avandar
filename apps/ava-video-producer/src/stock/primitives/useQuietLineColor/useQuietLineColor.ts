import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getColorOver } from "../getColorOver/getColorOver";

/** What a line lies on: the ground, or a card with the color of surfaces. */
export type LineBackground = "ground" | "surface";

/** The contrast from which a thin line can be told from what is behind it. */
const VISIBLE = 1.5;
/** The shares of a color that are tried on the way to its background. */
const NUM_SHARES = 20;

/**
 * The color of a line or a dot that steps back behind the accent, such as the
 * outline of a place that was not chosen. It is the theme's inactive color,
 * as long as it can be told from what the line lies on. Otherwise the muted
 * text color stands in, or black or white if a theme's card hides that too. A
 * color that stands out more than the accent is mixed with the background
 * until it no longer does.
 *
 * Say what the line lies on: cards may have any color of their own. Words
 * keep their own colors.
 */
export function useQuietLineColor({
  accent,
  on,
}: Readonly<{ accent: string; on: LineBackground }>): string {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { inactive, textMuted, ground, surface } =
    GraphicThemeHooks.useGraphicTokens().color;
  const behind =
    on === "ground" ? ground : getColorOver({ color: surface, behind: ground });
  const getContrast = (color: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground: getColorOver({ color, behind }),
      background: behind,
    });
  };
  const color =
    [inactive, textMuted, white].find((candidate) => {
      return getContrast(candidate) >= VISIBLE;
    }) ?? black;
  const most = Math.max(getContrast(accent), VISIBLE);
  if (getContrast(color) <= most) {
    return color;
  }
  const mixed = Array.from({ length: NUM_SHARES }, (_, step) => {
    return getColorOver({ color, behind, opacity: 1 - step / NUM_SHARES });
  });
  return (
    mixed.find((candidate) => {
      return getContrast(candidate) <= most;
    }) ?? color
  );
}
