import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getPhrasePositionsFromSentenceParts,
  type PlacedPhrasePart,
} from "./getPhrasePositionsFromSentenceParts";
import type { Input } from "./UtteranceToModelDraft.schema";

/** The parts of the sentence, each at its place. */
export function useSentenceParts({
  sentenceParts,
}: Readonly<Input>): PlacedPhrasePart[] {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return getPhrasePositionsFromSentenceParts(sentenceParts, theme);
}
