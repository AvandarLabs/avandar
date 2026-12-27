import { Motion } from "../../../motion";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** How far text steps back into the ground when no color of a theme does. */
const STEP_BACK = 0.4;

type UseQuietColorsResult = {
  /** For words and numbers. */
  text: string;
  /** For the box around a number. */
  line: string;
};

/**
 * The colors of the row of a case off view, never as strong as ordinary text.
 * Words take the theme's quiet text color and lines the color of what is
 * inactive. A color that stands out as much as ordinary text gives way to the
 * other one, and if both do, to that text part way into the ground. Read by
 * `CaseRow` and `OffViewSign`.
 */
export function useQuietColors(): UseQuietColorsResult {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const ordinary = text.graphic.data.color ?? color.text;
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground,
      background: color.ground,
    });
  };
  const getQuietest = (candidates: readonly string[]): string => {
    return (
      candidates.find((candidate) => {
        return getContrast(candidate) < getContrast(ordinary);
      }) ?? Motion.mixToken({ t: STEP_BACK, from: ordinary, to: color.ground })
    );
  };
  return {
    text: getQuietest([color.textMuted, color.inactive]),
    line: getQuietest([color.inactive, color.textMuted]),
  };
}
