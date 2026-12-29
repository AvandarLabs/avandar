import { TextContrast } from "../../videoTheme/TextContrast/TextContrast";
import { getOpaqueColor } from "./getOpaqueColor/getOpaqueColor";

/** What stands out enough, as WCAG 2 contrast ratios. */
export const LEAST_CONTRAST = {
  /** A line or an outline. */
  shape: 3,
  /** A number. */
  text: 4.5,
} as const;

/**
 * The first color that stands out enough from everything it may be painted
 * on, or without any the one that stands out most. A theme may have any
 * color, also one that lets everything through or that its ground swallows.
 */
export function getClearColor({
  candidates,
  grounds,
  least,
}: Readonly<{
  /** The best one first. Each may let some of the ground through. */
  candidates: readonly string[];
  /** Opaque colors. */
  grounds: readonly string[];
  least: number;
}>): string {
  const getContrast = (color: string): number => {
    return Math.min(
      ...grounds.map((ground) => {
        return TextContrast.getContrastRatioFromColors({
          foreground: getOpaqueColor({ color, behind: ground }),
          background: ground,
        });
      }),
    );
  };
  const clear = candidates.find((color) => {
    return getContrast(color) >= least;
  });
  return (
    clear ??
    candidates.reduce((best, color) => {
      return getContrast(color) > getContrast(best) ? color : best;
    })
  );
}
