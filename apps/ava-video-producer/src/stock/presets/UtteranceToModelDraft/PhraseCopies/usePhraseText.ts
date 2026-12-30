import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD_ROOMS, type Point } from "../draftLayoutHelpers";
import {
  SENTENCE_FONT_SIZE,
  type PlacedPhrasePart,
} from "../getPhrasePositionsFromSentenceParts";
import { CARD_TEXT_WIDTH } from "../useDraftType";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { DraftItem } from "../getDraftItems";

/**
 * The room under the first baseline. It is short, so that the lines stay as
 * close together as lines may be and the phrase takes little of the stage.
 */
const ROOM_BELOW = 16;

/**
 * A phrase as it is in the sentence, in lines as wide as those of a card. It is
 * measured where it comes down.
 */
export function usePhraseText({
  item: { kind, index },
  end: { x, y },
  parts,
  partIndex,
}: Readonly<{
  item: DraftItem;
  end: Point;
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
