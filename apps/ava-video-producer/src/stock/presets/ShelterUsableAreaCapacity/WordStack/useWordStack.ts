import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWordStack } from "./wordStackHelpers";
import type { PlacedStack, StackedWords, StackRoom } from "./wordStackHelpers";

/** Where labels under each other stand in a room, in the theme's type. */
export function useWordStack(
  words: Readonly<Omit<StackedWords, "role"> & { room: StackRoom }>,
): PlacedStack {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return getWordStack({ ...words, role });
}
