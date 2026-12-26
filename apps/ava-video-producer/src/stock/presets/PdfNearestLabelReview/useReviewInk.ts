import {
  type LabelCard,
  useCardInk,
} from "../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The color of everything measured on a card: that of the words on it. */
export function useReviewInk(card: LabelCard): string {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  return useCardInk(card) ?? data.color;
}
