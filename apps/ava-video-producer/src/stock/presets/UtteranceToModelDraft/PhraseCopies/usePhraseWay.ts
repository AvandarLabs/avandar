import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCardRooms } from "../DraftModel/getCardRooms";
import { getSlipBox } from "./getSlipBox";
import { getPhraseEnd, getPhraseWay } from "./phraseWayHelpers";
import { usePhraseText } from "./usePhraseText";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Edges, Point } from "../draftLayoutHelpers";
import type { DraftItem } from "../getDraftItems";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { DraftType } from "../useDraftType";
import type { Input } from "../UtteranceToModelDraft.schema";

/** How far a hand-drawn outline may stray from its shape. */
const STRAY = 1.5;
/** The slip of a phrase that preflight could not measure. */
const NO_BOX: Edges = { left: 0, top: 0, right: 0, bottom: 0 };

type UsePhraseWayOptions = {
  input: Input;
  item: DraftItem;
  parts: readonly PlacedPhrasePart[];
  partIndex: number;
  type: DraftType;
  /** The part of the stage that the draft's title keeps for itself. */
  title: Edges;
};

/** The words of a phrase, the slip around them and the way of both. */
export function usePhraseWay({
  type,
  partIndex,
  title,
  ...goal
}: Readonly<UsePhraseWayOptions>): {
  way: Point[];
  fitted: StockTextLayout | undefined;
  box: Edges;
} {
  const { item, parts } = goal;
  const style = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { y: baseline } = getCardRooms({ ...goal, type, style }).label;
  const end = getPhraseEnd({ ...goal, baseline });
  const fitted = usePhraseText({ item, end, parts, partIndex });
  const box = fitted ? getSlipBox(fitted) : NO_BOX;
  const reach = useCappedStroke("hairline") / 2 + STRAY;
  const slip = {
    left: box.left - reach,
    top: box.top - reach,
    right: box.right + reach,
    bottom: box.bottom + reach,
  };
  const part = parts[partIndex];
  return {
    way: getPhraseWay({ ...goal, end, part, slip, title }),
    fitted,
    box,
  };
}
