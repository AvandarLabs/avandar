import {
  getClearColor,
  LEAST_CONTRAST,
} from "../../../primitives/getClearColor";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The colors the shop is drawn in, each of them visible on its ground. */
export type ShopColors = {
  /** The retailer, the goods and the basket. */
  accent: string;
  /** The shopper, the order slip and the rim around the first gap. */
  highlight: string;
  /** The mark on vegetables. */
  positive: string;
  /** The carrier. */
  carrier: string;
  /** The faces of goods and of the slip. Lets nothing through. */
  face: string;
  /** The counts on the shelf. */
  print: string;
};

/**
 * Picks the shop's colors from the theme and the requested accent. A theme
 * may name a transparent color or one its ground swallows, and then the
 * people, their goods and the carrier fall back on the theme's text color.
 */
export function useShopColors(accent: string): ShopColors {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  const face = getOpaqueColor({ color: color.surface, behind: color.ground });
  const fallbacks = [color.text, mantine.black, mantine.white];
  const getShapeColor = (first: string): string => {
    return getClearColor({
      candidates: [first, ...fallbacks],
      grounds: [color.ground, face],
      least: LEAST_CONTRAST.shape,
    });
  };
  return {
    accent: getShapeColor(accent),
    highlight: getShapeColor(color.highlight),
    positive: getShapeColor(color.positive),
    carrier: getShapeColor(color.inactive),
    face,
    print: getClearColor({
      candidates: fallbacks,
      grounds: [color.ground],
      least: LEAST_CONTRAST.text,
    }),
  };
}
