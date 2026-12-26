import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** How a line of an entrance is painted. */
export type EntranceInk = {
  color: string;
  opacity: number;
  strokeWidth: number;
};

/** The lines of an entrance and of what is in its way. */
export type EntranceInks = { frame: EntranceInk; barrier: EntranceInk };

/** The most a quiet line stands out, as a share of the chosen one. */
const QUIET_SHARE = 0.75;
/** The contrast under which a theme's quiet color is as good as invisible. */
const LEAST_CONTRAST = 1.5;
/** Times the range of opacities is cut in half to find the right one. */
const NUM_HALVINGS = 12;

/** The contrast a color has with the ground when it is painted on it. */
function _getContrast({
  color,
  opacity,
  ground,
}: Readonly<{ color: string; opacity: number; ground: string }>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: getColorOver({ color, behind: ground, opacity }),
    background: ground,
  });
}

/** The strongest opacity at which a color stays under a contrast. */
function _getQuietOpacity({
  most,
  ...paint
}: Readonly<{ color: string; ground: string; most: number }>): number {
  if (_getContrast({ ...paint, opacity: 1 }) <= most) {
    return 1;
  }
  return Array.from({ length: NUM_HALVINGS }).reduce<{
    low: number;
    high: number;
  }>(
    ({ low, high }) => {
      const middle = (low + high) / 2;
      return _getContrast({ ...paint, opacity: middle }) <= most
        ? { low: middle, high }
        : { low, high: middle };
    },
    { low: 0, high: 1 },
  ).low;
}

/**
 * The lines of a service's entrance. The chosen one takes the accent and a
 * heavier line. The others keep the theme's quiet colors, held back where a
 * theme makes those brighter than its accent, and replaced where it makes them
 * invisible. Every line of `ServiceEntrance` is painted with these.
 */
export function useEntranceInks({
  accent,
  isChosen,
}: Readonly<{ accent: string; isChosen: boolean }>): EntranceInks {
  const { ground, inactive, highlight, text } =
    GraphicThemeHooks.useGraphicTokens().color;
  const quietWidth = useCappedStroke("default");
  const chosenWidth = useCappedStroke("emphasis");
  if (isChosen) {
    const ink = { color: accent, opacity: 1, strokeWidth: chosenWidth };
    return { frame: ink, barrier: ink };
  }
  const most =
    QUIET_SHARE * _getContrast({ color: accent, opacity: 1, ground });
  const [frame, barrier] = [inactive, highlight].map((themeColor) => {
    const isLost =
      _getContrast({ color: themeColor, opacity: 1, ground }) < LEAST_CONTRAST;
    const color = isLost ? text : themeColor;
    const opacity = _getQuietOpacity({ color, ground, most });
    return { color, opacity, strokeWidth: quietWidth };
  });
  return { frame, barrier };
}
