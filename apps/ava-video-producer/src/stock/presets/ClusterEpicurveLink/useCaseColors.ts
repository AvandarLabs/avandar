import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../primitives/getColorOver/getColorOver";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LineBackground } from "../../primitives/useQuietLineColor/useQuietLineColor";

/** The opaque fill of a case's mark, and the color of the number on it. */
export type CaseFill = { fill: string; ink: string };

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;
/** A mark that was not found yet can be seen, but steps back in any theme. */
const QUIET = { least: 0.25, most: 0.6 };

/**
 * The colors of pins and blocks. `light` says how far a case was found: 0 is
 * the quiet color all cases have in common, 1 is exactly the accent.
 */
export function useCaseColors({
  accent,
  on,
}: Readonly<{ accent: string; on: LineBackground }>): (
  light: number,
) => CaseFill {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { alpha, color, text } = GraphicThemeHooks.useGraphicTokens();
  const quietLine = useQuietLineColor({ accent, on });
  const { ground, surface, onAccent } = color;
  const behind =
    on === "ground" ? ground : getColorOver({ color: surface, behind: ground });
  const quiet = getColorOver({
    color: quietLine,
    opacity: Math.min(QUIET.most, Math.max(QUIET.least, alpha.dimmed)),
    behind,
  });
  const found = getColorOver({ color: accent, behind });
  const inks = [text.graphic.data.color, onAccent, black, white];
  return (light) => {
    const fill = getColorOver({ color: found, opacity: light, behind: quiet });
    const getContrast = (ink: string): number => {
      return TextContrast.getContrastRatioFromColors({
        foreground: getColorOver({ color: ink, behind: fill }),
        background: fill,
      });
    };
    const ink =
      inks.find((candidate) => {
        return getContrast(candidate) >= READABLE;
      }) ?? black;
    return { fill, ink };
  };
}
