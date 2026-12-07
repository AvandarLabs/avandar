import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  ATOMIC_OUTBOX_ITEM,
  BOUNDARY_X,
  BOX_HALF_STROKE,
  COMMIT_STAMP_RADIUS,
  COMMIT_STAMP_Y,
  createOutboxNeighbor,
  ENCLOSURE_HEIGHT,
  ENCLOSURE_WIDTH,
  ENCLOSURE_X,
  ENCLOSURE_Y,
  getOutboxSlotDiagnostic,
  getOutboxStrokeHalf,
  LATCH_CLOSED_Y,
  LATCH_HANDLE_HEIGHT,
  LATCH_HANDLE_LEFT_X,
  LATCH_HANDLE_RIGHT_X,
  LATCH_LEFT_X,
  LATCH_OPEN_Y,
  LATCH_RIGHT_X,
  PROPOSAL_BAR_Y,
  PROPOSAL_SHEET_HEIGHT,
  PROPOSAL_SHEET_Y,
  PROPOSAL_WITHDRAWAL_DY,
  TICKET_Y,
} from "../AtomicOutboxTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AtomicOutboxCommit.schema";

type CaptionSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getUpperCaptionBottomY(
  slot: WrappedTextSlot,
  theme: ResolvedVideoTheme,
): number {
  const heavyHalf = getOutboxStrokeHalf(theme, "heavy");
  const emphasisHalf = getOutboxStrokeHalf(theme, "emphasis");
  const lines = getStockSlotLineBounds(slot);
  const enclosureLeft = ENCLOSURE_X - BOX_HALF_STROKE;
  const enclosureRight = ENCLOSURE_X + ENCLOSURE_WIDTH + BOX_HALF_STROKE;
  const latchHandleLeft = LATCH_HANDLE_LEFT_X - emphasisHalf;
  const latchHandleRight = LATCH_HANDLE_RIGHT_X + emphasisHalf;
  const hitsHandle = lines.some((line) => {
    return line.xMax > latchHandleLeft && line.xMin < latchHandleRight;
  });
  const hitsLatch = lines.some((line) => {
    return line.xMax > LATCH_LEFT_X && line.xMin < LATCH_RIGHT_X;
  });
  const hitsEnclosure = lines.some((line) => {
    return line.xMax > enclosureLeft && line.xMin < enclosureRight;
  });
  return Math.max(
    0.01,
    Math.min(
      STOCK_TEXT_CANVAS.height,
      hitsEnclosure ? ENCLOSURE_Y - BOX_HALF_STROKE : STOCK_TEXT_CANVAS.height,
      hitsLatch ? LATCH_OPEN_Y - heavyHalf : STOCK_TEXT_CANVAS.height,
      hitsHandle
        ? LATCH_OPEN_Y - LATCH_HANDLE_HEIGHT - emphasisHalf
        : STOCK_TEXT_CANVAS.height,
    ),
  );
}

function _buildUpperCaptionSlot(
  theme: ResolvedVideoTheme,
  fieldPath: readonly [string, string],
  text: string,
  geometry: Readonly<{
    x: number;
    y: number;
    width: number;
    fontSize: 16 | 18;
    maxLines: number;
  }>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      ATOMIC_OUTBOX_ITEM,
      fieldPath,
      text,
      geometry.x,
      geometry.y,
      geometry.width,
      geometry.fontSize,
      geometry.maxLines,
    ),
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("outbox.enclosure", "sketch.box"),
      shapeNeighbor: createOutboxNeighbor("outbox.latch", "sketch.shape"),
      motionNeighbor: createOutboxNeighbor("outbox.latch", "motion.travel"),
      includeTravel: true,
    }),
  };
  return {
    ...base,
    availableBounds: {
      x: 0,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: _getUpperCaptionBottomY(base, theme),
    },
  };
}

function _getColumnHeaderTopY(
  slot: WrappedTextSlot,
  theme: ResolvedVideoTheme,
): number {
  const heavyHalf = getOutboxStrokeHalf(theme, "heavy");
  const emphasisHalf = getOutboxStrokeHalf(theme, "emphasis");
  const lines = getStockSlotLineBounds(slot);
  const latchHandleLeft = LATCH_HANDLE_LEFT_X - emphasisHalf;
  const latchHandleRight = LATCH_HANDLE_RIGHT_X + emphasisHalf;
  const hitsHandle = lines.some((line) => {
    return line.xMax > latchHandleLeft && line.xMin < latchHandleRight;
  });
  return Math.max(
    ENCLOSURE_Y + BOX_HALF_STROKE,
    LATCH_CLOSED_Y + heavyHalf,
    hitsHandle ? LATCH_CLOSED_Y + emphasisHalf : 0,
  );
}

function _getColumnHeaderBounds(
  slot: WrappedTextSlot,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  side: "local" | "outbox",
) {
  const isLocal = side === "local";
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: ENCLOSURE_WIDTH,
    height: ENCLOSURE_HEIGHT,
    radius: theme.semantic.corner.cell * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: ENCLOSURE_Y,
  });
  const left = isLocal
    ? ENCLOSURE_X + BOX_HALF_STROKE + inset
    : BOUNDARY_X + BOX_HALF_STROKE;
  const right = isLocal
    ? BOUNDARY_X - BOX_HALF_STROKE
    : ENCLOSURE_X + ENCLOSURE_WIDTH - BOX_HALF_STROKE - inset;
  const top = _getColumnHeaderTopY(slot, theme);
  const bottom =
    !isLocal && input.outcome === "commit"
      ? TICKET_Y - BOX_HALF_STROKE
      : PROPOSAL_SHEET_Y - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildColumnHeaderSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  side: "local" | "outbox",
): WrappedTextSlot {
  const isLocal = side === "local";
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      ATOMIC_OUTBOX_ITEM,
      ["labels", side],
      isLocal ? input.labels.local : input.labels.outbox,
      isLocal ? 100 : 540,
      180,
      320,
      16,
      3,
    ),
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("outbox.enclosure", "sketch.box"),
      shapeNeighbor: createOutboxNeighbor("outbox.latch", "sketch.shape"),
      motionNeighbor: createOutboxNeighbor("outbox.latch", "motion.travel"),
      includeTravel: true,
    }),
  };
  return {
    ...base,
    availableBounds: _getColumnHeaderBounds(base, input, theme, side),
  };
}

function _getOutcomeTopY(isCommit: boolean, theme: ResolvedVideoTheme): number {
  const sheetWithdrawnBottom =
    PROPOSAL_SHEET_Y +
    PROPOSAL_SHEET_HEIGHT +
    BOX_HALF_STROKE +
    PROPOSAL_WITHDRAWAL_DY;
  const barWithdrawnBottom =
    PROPOSAL_BAR_Y +
    PROPOSAL_WITHDRAWAL_DY +
    getOutboxStrokeHalf(theme, "default");
  return Math.max(
    ENCLOSURE_Y + ENCLOSURE_HEIGHT + BOX_HALF_STROKE,
    sheetWithdrawnBottom,
    barWithdrawnBottom,
    isCommit ? COMMIT_STAMP_Y + COMMIT_STAMP_RADIUS : 0,
  );
}

function _buildOutcomeSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const isCommit = input.outcome === "commit";
  const key = isCommit ? "committed" : "aborted";
  const top = _getOutcomeTopY(isCommit, theme);
  return {
    ...getStockLabelSlot(
      theme,
      ATOMIC_OUTBOX_ITEM,
      ["labels", key],
      isCommit ? input.labels.committed : input.labels.aborted,
      70,
      550,
      820,
      20,
      2,
    ),
    availableBounds: {
      x: 0,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("proposal.sheet", "sketch.box"),
      shapeNeighbor: createOutboxNeighbor(
        "proposal.local.progressBar",
        "sketch.shape",
      ),
      motionNeighbor: createOutboxNeighbor("outbox.outcome", "motion.reveal"),
      includeTravel: true,
      includeReveal: true,
      includeEntrance: isCommit,
    }),
  };
}

/**
 * Declares `copy.context`, `change.recordLabel`, `labels.local`,
 * `labels.outbox`, and `labels.committed`/`labels.aborted` for
 * `getAtomicOutboxTextSlots`.
 */
export function getAtomicOutboxCaptionSlots({
  input,
  theme,
}: Readonly<CaptionSlotsOptions>): WrappedTextSlot[] {
  return [
    _buildUpperCaptionSlot(theme, ["copy", "context"], input.copy.context, {
      x: 60,
      y: 55,
      width: 840,
      fontSize: 18,
      maxLines: 2,
    }),
    _buildUpperCaptionSlot(
      theme,
      ["change", "recordLabel"],
      input.change.recordLabel,
      {
        x: 70,
        y: 105,
        width: 820,
        fontSize: 16,
        maxLines: 1,
      },
    ),
    _buildColumnHeaderSlot(input, theme, "local"),
    _buildColumnHeaderSlot(input, theme, "outbox"),
    _buildOutcomeSlot(input, theme),
  ];
}
