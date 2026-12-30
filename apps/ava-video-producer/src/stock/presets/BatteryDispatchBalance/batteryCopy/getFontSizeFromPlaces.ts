import { prop } from "@avandar/utils";
import {
  FIT_TEXT_SIZES,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import {
  getBatteryTextLayout,
  type BatteryTextPlace,
} from "./getBatteryTextLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/**
 * The fixed sizes up to the theme's own, largest first. Type below the
 * smallest of them is hard to read, so a theme that asks for less gets that.
 */
function _getSizesFromThemeSize(themeSize: number): FitTextSize[] {
  const [smallest, ...larger] = FIT_TEXT_SIZES;
  const allowed = larger.filter((size) => {
    return size <= themeSize;
  });
  return [smallest, ...allowed].reverse();
}

/**
 * The one size for texts that stand together: the theme's own where they fit,
 * or the largest smaller one at which all of them do. Wrapped text comes in
 * fixed sizes only, so a theme size between two of them takes the smaller. A
 * smaller size with whole words is preferred over a larger one that breaks a
 * word in two.
 */
export function getFontSizeFromPlaces({
  getPlaces,
  role,
  themeSize = role.fontSize,
}: Readonly<{
  /** The places of all texts, which may move with their size. */
  getPlaces: (fontSize: FitTextSize) => readonly BatteryTextPlace[];
  role: ResolvedTypeStyle;
  /** The size of the texts' type step, if it is not the role's own. */
  themeSize?: number;
}>): FitTextSize {
  const candidates = _getSizesFromThemeSize(themeSize).map((fontSize) => {
    const layouts = getPlaces(fontSize).map((place) => {
      return getBatteryTextLayout({ box: { ...place, fontSize }, role });
    });
    return {
      fontSize,
      isFitting: layouts.every(prop("isFitting")),
      hasWholeWords: layouts.every(prop("hasWholeWords")),
    };
  });
  const { fontSize } =
    candidates.find(({ isFitting, hasWholeWords }) => {
      return isFitting && hasWholeWords;
    }) ??
    candidates.find(prop("isFitting")) ??
    // A text too long even for the smallest size is reported where it paints.
    candidates[candidates.length - 1];
  return fontSize;
}
