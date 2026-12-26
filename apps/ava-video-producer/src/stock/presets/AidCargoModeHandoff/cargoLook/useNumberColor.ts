import {
  getClearColor,
  LEAST_CONTRAST,
} from "../../../primitives/getClearColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCargoFaces } from "./useCargoFaces";

/**
 * The color of a number, which has to be readable wherever it is painted: its
 * own color if that is, or else the theme's text or ground color, black or
 * white. A theme may have light parcels on a dark ground, where the color of
 * its words is lost.
 */
export function useNumberColor({
  color,
  grounds,
}: Readonly<{
  color: string;
  /** The opaque colors that the number is painted on. */
  grounds: readonly string[];
}>): string {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { text } = GraphicThemeHooks.useGraphicTokens().color;
  const { ground } = useCargoFaces();
  return getClearColor({
    candidates: [color, text, ground, black, white],
    grounds,
    least: LEAST_CONTRAST.text,
  });
}
