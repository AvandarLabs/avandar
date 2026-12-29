import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { type LabelCard, useCardInk } from "./useCardInk";

/** The color of the words on a card, for lines that go with them. */
export function useCardLineInk(card: LabelCard): string {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  return useCardInk(card) ?? data.color;
}
