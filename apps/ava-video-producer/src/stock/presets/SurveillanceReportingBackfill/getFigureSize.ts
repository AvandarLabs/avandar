import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** How far a figure reaches over its baseline, by type size. */
export const FIGURE_HEIGHT = 0.785;

/**
 * The largest size up to the theme's own at which a figure has room. Letters
 * that a theme sets apart move closer in a narrow room, so they do not count.
 */
export function getFigureSize({
  role: { letterSpacing: _letterSpacing, ...role },
  themeSize,
  text,
  width,
}: Readonly<{
  role: ResolvedTypeStyle;
  themeSize: number;
  /** The widest of the figures that share the size. */
  text: string;
  width: number;
}>): FitTextSize {
  const sizes = getRoomySizes(themeSize);
  return (
    sizes.find((fontSize) => {
      const room = { text, width, maxLines: 1 };
      return getRoomyLabelLayout({ ...room, role, fontSize }) !== undefined;
    }) ?? sizes[sizes.length - 1]
  );
}
