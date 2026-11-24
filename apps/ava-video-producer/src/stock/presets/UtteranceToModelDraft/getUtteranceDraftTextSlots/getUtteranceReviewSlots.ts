import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  ACCEPTANCE_CHECK_LEFT_X,
  ACCEPTANCE_CHECK_TOP_Y,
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

function _doesNoteHitCheckmark(
  slot: WrappedTextSlot,
  checkLeft: number,
  checkTop: number,
): boolean {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (
    !measured.ok ||
    measured.value.profile === "classic" ||
    measured.value.layout.lines.length === 0
  ) {
    return false;
  }
  const firstBaseline = measured.value.layout.lines[0].baseline;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  return measured.value.layout.lines.some((line) => {
    if (line.run.graphemes.length === 0) {
      return false;
    }
    const bounds = getTextBoundsFromRun({
      run: line.run,
      anchor: "start",
      baseline: slot.y + line.baseline - firstBaseline,
    });
    return (
      slot.x + bounds.xMax + textStroke > checkLeft &&
      bounds.yMax + textStroke > checkTop
    );
  });
}

function _applyAcceptanceCheckBounds(
  slot: WrappedTextSlot,
  isAccepted: boolean,
  strokeHalf: number,
): WrappedTextSlot {
  if (!isAccepted || !slot.availableBounds) {
    return slot;
  }
  const checkLeft = ACCEPTANCE_CHECK_LEFT_X - strokeHalf;
  const checkTop = ACCEPTANCE_CHECK_TOP_Y - strokeHalf;
  if (!_doesNoteHitCheckmark(slot, checkLeft, checkTop)) {
    return slot;
  }
  const clampedBottom = Math.min(
    slot.availableBounds.y + slot.availableBounds.height,
    checkTop,
  );
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      height: Math.max(0.01, clampedBottom - slot.availableBounds.y),
    },
  };
}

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

function _buildNoteSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  topBounds: StockTextRectangle,
): WrappedTextSlot {
  const isAccepted = input.review.outcome === "accept";
  const diagnostic = getUtteranceSlotDiagnostic({
    theme,
    neighbor: createUtteranceNeighbor(
      isAccepted ? "review.acceptanceCheck" : "draft.sockets",
      isAccepted ? "sketch.shape" : "sketch.box",
    ),
    includeBox: true,
    includeShape: isAccepted,
    includeReveal: true,
  });
  return _applyAcceptanceCheckBounds(
    {
      ...getStockLabelSlot(
        theme,
        UTTERANCE_DRAFT_ITEM,
        ["review", "note"],
        input.review.note,
        480,
        515,
        420,
        12,
        3,
      ),
      availableBounds: topBounds,
      ...diagnostic,
    },
    isAccepted,
    getUtteranceEmphasisStrokeHalf(theme),
  );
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
  const reviewerSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      ["review", "reviewerLabel"],
      input.review.reviewerLabel,
      60,
      515,
      400,
      12,
      3,
    ),
    availableBounds: topBounds,
    ...getUtteranceSlotDiagnostic({
      theme,
      neighbor: createUtteranceNeighbor("draft.sockets", "sketch.box"),
      includeBox: true,
      includeReveal: true,
    }),
  };
  return [
    reviewerSlot,
    _buildNoteSlot(input, theme, topBounds),
    _buildStatusSlot(input, theme, socketBottomY),
  ];
}
