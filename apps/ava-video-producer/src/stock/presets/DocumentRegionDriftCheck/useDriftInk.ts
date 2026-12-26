import {
  type LabelCard,
  useCardInk,
} from "../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The color of the words on a card, for lines that go with them. */
export function useDriftInk(card: LabelCard): string {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  return useCardInk(card) ?? data.color;
}
