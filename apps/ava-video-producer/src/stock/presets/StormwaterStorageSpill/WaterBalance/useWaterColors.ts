import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  WATER_DESTINATIONS,
  type WaterDestination,
} from "./waterDestinations.constants";
import type { WaterBalance } from "./getWaterBalance";

/** The color of each destination, on the scene and in every key. */
export type WaterColors = Readonly<Record<WaterDestination, string>>;

/**
 * The color each destination has in the theme's palette. Without an excess the
 * overflow takes the color of the ground, so nothing on the stage suggests
 * that water crossed the crest.
 */
export function useWaterColors({
  amounts,
}: Readonly<Pick<WaterBalance, "amounts">>): WaterColors {
  const { categorical, ground } = GraphicThemeHooks.useGraphicTokens().color;
  const getColor = (destination: WaterDestination): string => {
    return categorical[WATER_DESTINATIONS[destination].category];
  };
  return {
    infiltration: getColor("infiltration"),
    discharge: getColor("discharge"),
    detained: getColor("detained"),
    overflow: amounts.overflow > 0 ? getColor("overflow") : ground,
  };
}
