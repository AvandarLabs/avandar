import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD_ROOMS, type Point } from "../draftLayout";
import {
  SENTENCE_FONT_SIZE,
  type PlacedPhrasePart,
} from "../getPhrasePositionsFromSentenceParts";
import { CARD_TEXT_WIDTH } from "../useDraftType";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { DraftItem } from "../getDraftItems";

/** The room under the first baseline, so that the slip ends on its card. */
const ROOM_BELOW = 34;

/** A phrase as it is in the sentence, in lines as wide as those of a card. */
export function usePhraseText({
  item: { kind, index },
  point: { x, y },
  parts,
  partIndex,
}: Readonly<{
  item: DraftItem;
  /** Where the text is at this moment. */
  point: Point;
  parts: readonly PlacedPhrasePart[];
  partIndex: number;
}>): StockTextLayout | undefined {
  const theme = GraphicThemeHooks.useGraphicTheme();
  // Publication samples frames, so the whole curve must stay in range.
  const motion = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal"],
    neighbors: [],
  });
  return useLabelInRoom({
    ...{ x, y, bottom: y + ROOM_BELOW },
    text: parts[partIndex].text,
    width: CARD_TEXT_WIDTH,
    fontSize: SENTENCE_FONT_SIZE,
    maxLines: CARD_ROOMS.label.maxLines,
    anchor: kind === "relationships" ? "middle" : "start",
    fit: {
      slotId: `draft.${kind}.${index}.copy`,
      fieldPath: ["sentenceParts", partIndex, "text"],
      ...motion,
    },
  });
}
