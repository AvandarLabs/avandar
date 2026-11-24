import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  ACCEPTANCE_CHECK_LEFT_X,
  createUtteranceNeighbor,
  getUtteranceBottomSocketOuterY,
  getUtteranceEmphasisStrokeHalf,
  getUtteranceSlotDiagnostic,
  UTTERANCE_DRAFT_ITEM,
} from "../UtteranceDraftTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../UtteranceToModelDraft.schema";

type ReviewSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildStatusSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  socketBottomY: number,
): WrappedTextSlot {
  const isAccepted = input.review.outcome === "accept";
  const statusRight = isAccepted
    ? ACCEPTANCE_CHECK_LEFT_X - getUtteranceEmphasisStrokeHalf(theme)
    : STOCK_TEXT_CANVAS.width;
  const diagnostic = getUtteranceSlotDiagnostic({
    theme,
    neighbor: createUtteranceNeighbor(
      isAccepted ? "review.acceptanceCheck" : "review.footer",
      isAccepted ? "sketch.shape" : "motion.reveal",
    ),
    includeShape: isAccepted,
    includeReveal: true,
  });
  return {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      ["copy", isAccepted ? "accepted" : "pending"],
      isAccepted ? input.copy.accepted : input.copy.pending,
      60,
      565,
      810,
      12,
      2,
    ),
    slotId: "review.status",
    availableBounds: {
      x: 0,
      y: socketBottomY,
      width: Math.max(0.01, statusRight),
      height: STOCK_TEXT_CANVAS.height - socketBottomY,
    },
    ...diagnostic,
  };
}

function _buildTopReviewSlot(
  theme: ResolvedVideoTheme,
  field: "reviewerLabel" | "note",
  text: string,
  x: number,
  width: number,
  bounds: StockTextRectangle,
  diagnostic: ReturnType<typeof getUtteranceSlotDiagnostic>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      ["review", field],
      text,
      x,
      515,
      width,
      12,
      3,
    ),
    availableBounds: bounds,
    ...diagnostic,
  };
}

/**
 * Declares `review.reviewerLabel`, `review.note`, and `review.status` slots
 * with socket clearance and optional acceptance-checkmark bounds.
 */
export function getUtteranceReviewSlots({
  input,
  theme,
}: Readonly<ReviewSlotsOptions>): WrappedTextSlot[] {
  const socketBottomY = getUtteranceBottomSocketOuterY(input);
  const topBounds: StockTextRectangle = {
    x: 0,
    y: socketBottomY,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height - socketBottomY,
  };
  const topDiagnostic = getUtteranceSlotDiagnostic({
    theme,
    neighbor: createUtteranceNeighbor("draft.sockets", "sketch.box"),
    includeBox: true,
    includeReveal: true,
  });
  return [
    _buildTopReviewSlot(
      theme,
      "reviewerLabel",
      input.review.reviewerLabel,
      60,
      400,
      topBounds,
      topDiagnostic,
    ),
    _buildTopReviewSlot(
      theme,
      "note",
      input.review.note,
      480,
      420,
      topBounds,
      topDiagnostic,
    ),
    _buildStatusSlot(input, theme, socketBottomY),
  ];
}
