import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DECISION_LABEL_SIZE } from "./DuplicateDecisionLabel/DuplicateDecisionLabel.constants";
import type { DuplicateCard } from "./getDuplicateCardsFromProgress";

/** Where the name of a stack's alternatives stands. */
export type AlternativesPlace = {
  /** Whether it is on the first tab in sight, or under the whole stack. */
  isOnTab: boolean;
  x: number;
  y: number;
  width: number;
  anchor: "start" | "end";
};

/** The end of a tab that the longest ID leaves free. */
const TAB_LANE = { width: 198, padding: 12, baseline: 16 };
/** Right under the last edge of the stack. */
const UNDER_STACK = { width: 416, baseline: 14 };

/** Whether a name takes a single line in the free end of a tab. */
function _hasTabRoom({
  text,
  data,
}: Readonly<{
  text: string;
  data: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"];
}>): boolean {
  const slot = getRoomyLabelSlot({
    text,
    x: 0,
    y: 0,
    width: TAB_LANE.width,
    fontSize: DECISION_LABEL_SIZE,
    maxLines: 1,
    bottom: 0,
    role: { ...data, letterSpacing: undefined },
    item: "duplicate-review-stack",
    fit: { slotId: "alternatives", fieldPath: ["labels", "alternatives"] },
  });
  return getTextFitInsideOwnBounds(slot).ok;
}

/**
 * The name goes on the edge of the first alternative that sticks out under the
 * retained card, beside its ID. A name too long for that goes under the stack.
 * Letters that a theme sets apart do not count, because they can move closer.
 * Read by `DuplicateAlternativesLabel`.
 */
export function useAlternativesPlace({
  cards,
  text,
}: Readonly<{
  /** One group's cards from the back to the front. */
  cards: readonly DuplicateCard[];
  text: string;
}>): AlternativesPlace {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const isOnTab = _hasTabRoom({ text, data });
  const front = cards[cards.length - 1];
  const first = cards[cards.length - 2];
  if (isOnTab) {
    return {
      isOnTab,
      x: first.x + first.width - TAB_LANE.padding,
      y: front.y + front.height + TAB_LANE.baseline,
      width: TAB_LANE.width,
      anchor: "end",
    };
  }
  const bottom = Math.max(
    ...cards.map(({ y, height }) => {
      return y + height;
    }),
  );
  return {
    isOnTab,
    x: front.x,
    y: bottom + UNDER_STACK.baseline,
    width: UNDER_STACK.width,
    anchor: "start",
  };
}
