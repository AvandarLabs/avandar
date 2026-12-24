import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getOpaqueColor } from "./getOpaqueColor";
import { useCargoGrounds } from "./useCargoGrounds";

/** The contrast from which WCAG 2 calls a shape that means something clear. */
const CLEAR = 3;

/** From a color to another one, in equal steps. */
const SHARES = Array.from({ length: 11 }, (_, index) => {
  return index / 10;
});

/** The contrast of a color with the ground it is the hardest to see on. */
function _getLeastContrast({
  color,
  grounds,
}: Readonly<{ color: string; grounds: readonly string[] }>): number {
  return Math.min(
    ...grounds.map((ground) => {
      return TextContrast.getContrastRatioFromColors({
        foreground: getOpaqueColor({ color, behind: ground }),
        background: ground,
      });
    }),
  );
}

/**
 * A color for what holds a parcel. A theme may have any color, also one that
 * lets everything through or that the ground swallows, and then a parcel would
 * hang in the air. A color that can be seen stays as it is. Any other one is
 * mixed with the theme's text color, or else with black or white, but only as
 * far as it takes. Where nothing is clear, it is what can be seen best.
 */
export function useSeenColor(color: string): string {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { text } = GraphicThemeHooks.useGraphicTokens().color;
  const grounds = useCargoGrounds();
  if (_getLeastContrast({ color, grounds }) >= CLEAR) {
    return color;
  }
  const own = getOpaqueColor({ color, behind: grounds[0] });
  const candidates = [text, black, white].flatMap((goal) => {
    return SHARES.map((opacity) => {
      return getOpaqueColor({ color: goal, behind: own, opacity });
    });
  });
  const contrasts = candidates.map((candidate) => {
    return _getLeastContrast({ color: candidate, grounds });
  });
  const enough = Math.min(CLEAR, Math.max(...contrasts));
  return candidates[
    contrasts.findIndex((contrast) => {
      return contrast >= enough;
    })
  ];
}
