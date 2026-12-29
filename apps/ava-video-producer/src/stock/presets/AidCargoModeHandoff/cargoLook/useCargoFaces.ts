import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** What the things in a cargo handoff are filled with. */
export type CargoFaces = {
  /** For bodies: carriers, parcels and the cart. */
  surface: string;
  /** For wheels, which look cut out of the body behind them. */
  ground: string;
};

/**
 * The theme's surface and ground for things that pass in front of each other
 * in `AidCargoModeHandoff`. Neither lets anything behind it through.
 */
export function useCargoFaces(): CargoFaces {
  const { surface, ground } = GraphicThemeHooks.useGraphicTokens().color;
  return {
    surface: getOpaqueColor({ color: surface, behind: ground }),
    // Without an alpha, a color is what it looks like over itself.
    ground: getOpaqueColor({ color: ground, behind: ground }),
  };
}
