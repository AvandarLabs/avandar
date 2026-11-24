import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getPhrasePositionsFromSentenceParts,
  type PlacedPhrasePart,
} from "../getPhrasePositionsFromSentenceParts";
import { SENTENCE_BACKING_PADDING_BOTTOM } from "../UtteranceDraftTextGeometry";
import { getUtteranceHeadingSlots } from "./getUtteranceHeadingSlots";
import { getUtteranceReviewSlots } from "./getUtteranceReviewSlots";
import { getUtteranceSentencePartSlots } from "./getUtteranceSentencePartSlots";
import { getUtteranceSlipSlots } from "./getUtteranceSlipSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../UtteranceToModelDraft.schema";

type UtteranceSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _buildPartRelations(
  parts: readonly PlacedPhrasePart[],
): StockTextNeighbors[] {
  return parts.map((part, index) => {
    const aboveParts = parts.flatMap((other, otherIndex) => {
      return other.y < part.y ? [`sentenceParts.${otherIndex}`] : [];
    });
    const belowParts = parts.flatMap((other, otherIndex) => {
      return other.y > part.y ? [`sentenceParts.${otherIndex}`] : [];
    });
    return {
      slotId: `sentenceParts.${index}`,
      above: ["copy.source", "copy.example", ...aboveParts],
      below: [...belowParts, "copy.draft"],
    };
  });
}

function _buildRelations(
  parts: readonly PlacedPhrasePart[],
): StockTextNeighbors[] {
  const partIds = parts.map((_, index) => {
    return `sentenceParts.${index}`;
  });
  return [
    {
      slotId: "copy.source",
      below: ["copy.example", ...partIds, "copy.draft"],
    },
    {
      slotId: "copy.example",
      above: ["copy.source"],
      below: [...partIds, "copy.draft"],
    },
    ..._buildPartRelations(parts),
    {
      slotId: "copy.draft",
      above: ["copy.source", "copy.example", ...partIds],
    },
    {
      slotId: "review.reviewerLabel",
      right: ["review.note"],
      below: ["review.status"],
    },
    {
      slotId: "review.note",
      left: ["review.reviewerLabel"],
      below: ["review.status"],
    },
    {
      slotId: "review.status",
      above: ["review.reviewerLabel", "review.note"],
    },
  ];
}

function _clampDraftBelowBacking(
  slot: TextSlot,
  backingBottomY: number,
): TextSlot {
  if (slot.slotId !== "copy.draft" || !slot.availableBounds) {
    return slot;
  }
  const bottom = slot.availableBounds.y + slot.availableBounds.height;
  const clampedTop = Math.max(slot.availableBounds.y, backingBottomY);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      y: clampedTop,
      height: Math.max(0.01, bottom - clampedTop),
    },
  };
}

/**
 * Declares every `UtteranceToModelDraft` heading, measured sentence fragment,
 * traveling phrase copy, draft socket, and review caption slot.
 */
export function getUtteranceDraftTextSlots({
  input,
  theme,
}: Readonly<UtteranceSlotContext>): readonly TextSlot[] {
  const parts = getPhrasePositionsFromSentenceParts(input.sentenceParts, theme);
  const headings = getUtteranceHeadingSlots({ input, theme });
  const sentenceSlots = getUtteranceSentencePartSlots({ input, theme, parts });
  const slipSlots = getUtteranceSlipSlots({ input, theme, parts });
  const reviewSlots = getUtteranceReviewSlots({ input, theme });
  const backingBottomY =
    Math.max(
      ...parts.map((part) => {
        return part.y;
      }),
    ) + SENTENCE_BACKING_PADDING_BOTTOM;
  const stageSlots = withStockTextClearance(
    [...headings, ...sentenceSlots, ...reviewSlots],
    _buildRelations(parts),
  ).map((slot) => {
    return _clampDraftBelowBacking(slot, backingBottomY);
  });
  const headingCount = headings.length;
  const partCount = sentenceSlots.length;
  return [
    ...stageSlots.slice(0, headingCount + partCount),
    ...slipSlots,
    ...stageSlots.slice(headingCount + partCount),
  ];
}
