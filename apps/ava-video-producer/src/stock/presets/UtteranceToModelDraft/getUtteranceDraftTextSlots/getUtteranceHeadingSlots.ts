import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createUtteranceNeighbor,
  DRAFT_CAPTION_Y,
  getUtteranceDraftCaptionBottomY,
  getUtteranceSlotDiagnostic,
  SENTENCE_BACKING_TOP_Y,
  UTTERANCE_DRAFT_ITEM,
} from "../UtteranceDraftTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../UtteranceToModelDraft.schema";

type HeadingOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildDraftHeadingSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const isStacked = input.modelLayout === "stacked";
  const diagnostic = getUtteranceSlotDiagnostic({
    theme,
    neighbor: createUtteranceNeighbor(
      isStacked ? "draft.entities.0.socket" : "draft.relation.arrow",
      isStacked ? "sketch.box" : "sketch.shape",
    ),
    includeBox: isStacked,
    includeShape: !isStacked,
    includeReveal: true,
  });
  return {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      ["copy", "draft"],
      input.copy.draft,
      60,
      DRAFT_CAPTION_Y,
      840,
      16,
      2,
    ),
    availableBounds: {
      x: 0,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: getUtteranceDraftCaptionBottomY(input, theme),
    },
    ...diagnostic,
  };
}

/**
 * Declares `copy.source`, `copy.example`, and `copy.draft` heading slots with
 * backing and draft-region bounds for `getUtteranceDraftTextSlots`.
 */
export function getUtteranceHeadingSlots({
  input,
  theme,
}: Readonly<HeadingOptions>): WrappedTextSlot[] {
  const upperBounds = {
    x: 0,
    y: 0,
    width: STOCK_TEXT_CANVAS.width,
    height: SENTENCE_BACKING_TOP_Y,
  };
  const sourceSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      ["copy", "source"],
      input.copy.source,
      60,
      45,
      840,
      16,
      2,
    ),
    availableBounds: upperBounds,
  };
  const exampleSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      ["copy", "example"],
      input.copy.example,
      60,
      75,
      840,
      12,
      2,
    ),
    availableBounds: upperBounds,
  };
  return [sourceSlot, exampleSlot, _buildDraftHeadingSlot(input, theme)];
}
