import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../primitives/getColorOver/getColorOver";

/** What stands out enough from the ground, as WCAG 2 contrast ratios. */
export const LEAST_CONTRAST = {
  /** Text in the size of the values. */
  text: 4.5,
  /** A mark, a line or an outline. */
  mark: 3,
} as const;

/** The contrast of a color that may let some of the ground through. */
function _getPaintedContrast({
  color,
  ground,
}: Readonly<{ color: string; ground: string }>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: getColorOver({ color, behind: ground }),
    background: ground,
  });
}

/**
 * A bar's own color where it can be seen on the ground, or else the color of
 * the theme's text. An author may pick any color for a bar, also one that the
 * ground swallows, and its value still has to be read.
 */
export function getReadableColor({
  color,
  textColor,
  ground,
  least,
}: Readonly<{
  color: string;
  textColor: string;
  ground: string;
  least: number;
}>): string {
  const contrast = _getPaintedContrast({ color, ground });
  return contrast >= least ||
    contrast >= _getPaintedContrast({ color: textColor, ground })
    ? color
    : textColor;
}
