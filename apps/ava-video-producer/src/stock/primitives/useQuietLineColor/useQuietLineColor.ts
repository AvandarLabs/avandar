import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which a thin line can be told from the ground. */
const VISIBLE = 1.5;
/** The shares of a color that are tried on the way to the ground. */
const NUM_SHARES = 20;

/** An opaque color for a share of one color over another. */
function _getMixedColor({
  color,
  ground,
  share,
}: Readonly<{ color: string; ground: string; share: number }>): string {
  const [ink, behind] = [toRgba(color), toRgba(ground)];
  const alpha = ink.a * share;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * ink[channel] + (1 - alpha) * behind[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/**
 * The color of a line or a dot that steps back behind the accent, such as the
 * outline of a place that was not chosen. It is the theme's inactive color.
 * A theme may name one that cannot be seen; then the muted text color stands
 * in. It may also name one that stands out more than the accent; that one is
 * mixed with the ground until it no longer does.
 *
 * Use it for lines and dots on the ground. Words keep their own colors.
 */
export function useQuietLineColor(accent: string): string {
  const { inactive, textMuted, ground } =
    GraphicThemeHooks.useGraphicTokens().color;
  const getContrast = (color: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground: _getMixedColor({ color, ground, share: 1 }),
      background: ground,
    });
  };
  const color = getContrast(inactive) >= VISIBLE ? inactive : textMuted;
  const most = Math.max(getContrast(accent), VISIBLE);
  if (getContrast(color) <= most) {
    return color;
  }
  const mixed = Array.from({ length: NUM_SHARES }, (_, step) => {
    return _getMixedColor({ color, ground, share: 1 - step / NUM_SHARES });
  });
  return (
    mixed.find((candidate) => {
      return getContrast(candidate) <= most;
    }) ?? color
  );
}
