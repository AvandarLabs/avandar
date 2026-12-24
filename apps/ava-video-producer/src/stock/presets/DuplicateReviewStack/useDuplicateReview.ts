import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getDuplicateCardsFromProgress,
  type DuplicateCard,
} from "./getDuplicateCardsFromProgress";
import {
  getDuplicateScheduleFromMotion,
  type DuplicateSpan,
} from "./getDuplicateScheduleFromMotion";
import { useDuplicateOpacity } from "./useDuplicateOpacity";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DuplicateReviewStack.schema";

/** A card's corner before the corner style scales it. */
const CARD_CORNER = 5;

/** Where everything of the review stands on one frame, and what shows. */
export type DuplicateReview = {
  /** Starts the names of the clips. */
  id: string;
  input: Input;
  accent: string;
  /** The corner of every card. */
  radius: number;
  /** How visible each row of cards is. The headings come with the first. */
  entered: number[];
  /** Every card from the back to the front. */
  cards: DuplicateCard[];
  /**
   * The cards the comparing line joins, in the input's order. Those of a stack
   * stay where they are compared, those of a pair are where they show.
   */
  comparedCards: DuplicateCard[];
  /** From 0 to 1, until the bracket has reached the last value. */
  reached: number;
  /** From 0 to 1, until the cards are in their last places. */
  folded: number;
  /** How visible the marks are that compare the values. */
  compared: number;
  /** How visible the authored outcome is. */
  decided: number;
  /** How visible the name of the closed alternatives is. */
  named: number;
};

/** What is left of a mark that leaves during a span, from 1 to 0. */
function _getLeft({
  frame,
  span: { from, to },
}: Readonly<{ frame: number; span: DuplicateSpan }>): number {
  return frame < from ? 1 : Math.max(0, (to - frame) / (to - from || 1));
}

/**
 * One frame of the review. Border, role, paint order and folding all start
 * from the same cue here, so none of them can tell the outcome early. Read by
 * `DuplicateReviewStack`.
 */
export function useDuplicateReview({
  id,
  frame,
  input,
  accent,
}: Readonly<GraphicProps & { input: Input }>): DuplicateReview {
  const { corner } = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const getOpacity = useDuplicateOpacity(frame);
  const schedule = getDuplicateScheduleFromMotion(motion);
  const easing = getLandingEasingFromCurve(motion.entrance.easing);
  const getTravel = (span: DuplicateSpan): number => {
    return getForwardProgress({ frame, ...span, easing });
  };
  const { deciding } = schedule;
  const aligned = getTravel(schedule.aligning);
  const folded = getTravel(schedule.folding);
  const decided = getOpacity(deciding);
  const cards = getDuplicateCardsFromProgress({
    input,
    progress: { aligned, folded, isDecided: frame >= deciding.from },
  });
  return {
    id,
    input,
    accent,
    radius: corner(CARD_CORNER),
    entered: schedule.entering.map(getOpacity),
    cards,
    comparedCards: getDuplicateCardsFromProgress({
      input,
      progress: {
        aligned,
        folded: input.finalView === "comparison-pair" ? folded : 0,
        isDecided: false,
      },
    }),
    reached: getTravel(schedule.comparing),
    folded,
    compared:
      getOpacity(schedule.comparing) * _getLeft({ frame, span: deciding }),
    decided,
    named: getOpacity(schedule.naming),
  };
}
