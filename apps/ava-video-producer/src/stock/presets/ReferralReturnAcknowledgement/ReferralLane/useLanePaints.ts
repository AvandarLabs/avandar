import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

/** What something that travels is painted with. */
export type LanePaint = { color: string; opacity?: number };

/**
 * The paint of the person with their slip and of the message. The one the
 * author follows has the accent. The other has the first of the theme's
 * colors that stands out less, and in a theme without one the accent itself,
 * faded. Read by `ReferralLane`.
 */
export function useLanePaints({
  emphasis,
  accent,
}: Readonly<{ emphasis: Input["emphasis"]; accent: string }>): {
  journey: LanePaint;
  message: LanePaint;
} {
  const { color, alpha } = GraphicThemeHooks.useGraphicTokens();
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground,
      background: color.surface,
    });
  };
  const quietColor = [color.accentAlt, color.inactive, color.textMuted].find(
    (candidate) => {
      return getContrast(candidate) < getContrast(accent);
    },
  );
  const followed = { color: accent };
  const quiet = quietColor
    ? { color: quietColor }
    : { color: accent, opacity: alpha.guide };
  return emphasis === "person-journey"
    ? { journey: followed, message: quiet }
    : { journey: quiet, message: followed };
}
