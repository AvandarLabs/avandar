import {
  getClearColor,
  LEAST_CONTRAST,
} from "../../../primitives/getClearColor";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCargoFaces } from "./useCargoFaces";
import { useCargoGrounds } from "./useCargoGrounds";

/** From a color to another one, in equal steps. */
const SHARES = Array.from({ length: 11 }, (_, index) => {
  return index / 10;
});

/**
 * A color for the lines of what holds a parcel, which run over the ground and
 * over bodies. In a color that nobody sees, a parcel would hang in the air. A
 * color that can be seen stays as it is. Any other one is mixed with the
 * theme's text color, or else with black or white, but only as far as it
 * takes.
 */
export function useSeenColor(color: string): string {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { text } = GraphicThemeHooks.useGraphicTokens().color;
  const { surface } = useCargoFaces();
  const painted = useCargoGrounds();
  const own = getOpaqueColor({ color, behind: painted[0] });
  const mixes = [text, black, white].flatMap((goal) => {
    return SHARES.map((opacity) => {
      return getOpaqueColor({ color: goal, behind: own, opacity });
    });
  });
  return getClearColor({
    candidates: [color, ...mixes],
    grounds: [...painted, surface],
    least: LEAST_CONTRAST.shape,
  });
}
