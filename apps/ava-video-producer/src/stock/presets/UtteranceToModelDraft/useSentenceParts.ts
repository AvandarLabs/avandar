import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getPhrasePositionsFromSentenceParts,
  type PlacedPhrasePart,
} from "./getPhrasePositionsFromSentenceParts";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./UtteranceToModelDraft.schema";

/** The strip the sentence is written on. Its height follows the lines. */
const STRIP = { x: 44, y: 96, width: 896, below: 14 };

/** The strip behind the sentence, down to under the lines of its phrases. */
export function getSentenceStrip(
  parts: readonly PlacedPhrasePart[],
): StockTextRectangle {
  const { below, ...strip } = STRIP;
  const lowest = Math.max(...parts.map(prop("y")));
  return { ...strip, height: lowest - strip.y + below };
}

/** The parts of the sentence, each at its place. */
export function useSentenceParts({
  sentenceParts,
}: Readonly<Input>): PlacedPhrasePart[] {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return getPhrasePositionsFromSentenceParts(sentenceParts, theme);
}
