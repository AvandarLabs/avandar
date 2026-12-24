import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which WCAG 2 calls a shape that means something clear. */
const DISTINCT = 3;
/** How many colors of a gradient are looked at, from one end to the other. */
const NUM_COLORS = 9;

/** One color over an opaque one that shows through it, as an opaque color. */
function _getColorOver({
  color,
  behind,
  opacity = 1,
}: Readonly<{ color: string; behind: string; opacity?: number }>): string {
  const [ink, ground] = [toRgba(color), toRgba(behind)];
  const alpha = ink.a * opacity;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * ink[channel] + (1 - alpha) * ground[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/**
 * The opaque colors the ground may have. A theme's fill need not be its
 * `ground` color, and one that lets something through may be on anything
 * between black and white.
 */
function useGroundColors(): string[] {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { groundFill } = GraphicThemeHooks.useGraphicTokens().color;
  const [from, to] =
    groundFill.type === "solid"
      ? [groundFill.color, groundFill.color]
      : [groundFill.from, groundFill.to];
  return [black, white].flatMap((behind) => {
    const first = _getColorOver({ color: from, behind });
    const last = _getColorOver({ color: to, behind });
    return Array.from({ length: NUM_COLORS }, (_unused, index) => {
      const opacity = index / (NUM_COLORS - 1);
      return _getColorOver({ color: last, behind: first, opacity });
    });
  });
}

/**
 * The color of an output that never moves: the theme's color for resting
 * shapes, or its next quiet color if that one is clear or lost on the ground.
 * If none of them stands out enough, the one that stands out most.
 */
export function useFixedColor(): string {
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  const { inactive, textMuted, text } =
    GraphicThemeHooks.useGraphicTokens().color;
  const grounds = useGroundColors();
  const colors = [inactive, textMuted, text, mantine.white, mantine.black];
  const contrasts = colors.map((color) => {
    return Math.min(
      ...grounds.map((behind) => {
        return TextContrast.getContrastRatioFromColors({
          foreground: _getColorOver({ color, behind }),
          background: behind,
        });
      }),
    );
  });
  const enough = Math.min(DISTINCT, Math.max(...contrasts));
  return colors[
    contrasts.findIndex((contrast) => {
      return contrast >= enough;
    })
  ];
}
