import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";

/** The contrast from which WCAG 2 calls text readable. */
export const READABLE = 4.5;
/** The contrast from which WCAG 2 calls a shape that means something clear. */
export const DISTINCT = 3;

/** The contrast of a color with an opaque one that it may let through. */
export function getContrastOver({
  color,
  behind,
}: Readonly<{ color: string; behind: string }>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: getColorOver({ color, behind }),
    background: behind,
  });
}
