import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The cards of a graphic, by the theme color they are filled with. */
export type LabelCard = "surface" | "elevated" | "copy";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/** A color over an opaque one that may show through it. */
function _getColorOver({
  color,
  behind,
}: Readonly<{ color: string; behind: string }>): string {
  const [ink, ground] = [toRgba(color), toRgba(behind)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = ink.a * ink[channel] + (1 - ink.a) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/**
 * The fill of a copy that moves over other cards and their edges. None of them
 * may show through it, whatever the theme makes of its cards.
 */
export function useCopyFill(): string {
  const { elevated, surface, ground } =
    GraphicThemeHooks.useGraphicTokens().color;
  return toRgba(elevated).a === 1
    ? elevated
    : _getColorOver({
        color: elevated,
        behind: _getColorOver({ color: surface, behind: ground }),
      });
}

/**
 * The color of words on a card: the theme's own for exact data, or where that
 * one is lost on the card, the color of the theme that stands out most from
 * it. A theme may have light cards on a dark ground.
 */
export function useCardInk(card: LabelCard | undefined): string | undefined {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const copyFill = useCopyFill();
  if (!card) {
    return undefined;
  }
  const behind = _getColorOver({
    color: card === "copy" ? copyFill : color[card],
    behind: color.ground,
  });
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground: _getColorOver({ color: foreground, behind }),
      background: behind,
    });
  };
  const usual = text.graphic.data.color;
  return getContrast(usual) >= READABLE
    ? undefined
    : [usual, color.ground, black, white].reduce((best, candidate) => {
        return getContrast(candidate) > getContrast(best) ? candidate : best;
      });
}
