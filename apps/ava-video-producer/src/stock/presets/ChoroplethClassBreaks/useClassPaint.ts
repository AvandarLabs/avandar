import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ZoneClass } from "./getZoneClass";

/** How a class is painted, on the map as well as in every key. */
export type ClassPaint = {
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeDasharray?: string;
};

/** One paint for each class. A zone without data has a dashed edge. */
export function useClassPaint(accent: string): Record<ZoneClass, ClassPaint> {
  const { accentAlt, inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const { opacity, dash } = GraphicThemeHooks.useGraphicTheme().atomic;
  const quiet = opacity["15"];
  return {
    low: { fill: accentAlt, fillOpacity: quiet, stroke: accentAlt },
    high: { fill: accent, fillOpacity: opacity["45"], stroke: accent },
    missing: {
      ...{ fill: inactive, fillOpacity: quiet, stroke: inactive },
      strokeDasharray: dash.medium.join(" "),
    },
  };
}
