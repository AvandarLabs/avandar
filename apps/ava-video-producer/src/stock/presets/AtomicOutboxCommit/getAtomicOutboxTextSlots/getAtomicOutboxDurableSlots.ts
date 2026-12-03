import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { PENDING_DELIVERY_MESSAGE } from "../AtomicOutboxCommit.controls";
import {
  ATOMIC_OUTBOX_ITEM,
  BOUNDARY_X,
  BOX_HALF_STROKE,
  createOutboxNeighbor,
  ENCLOSURE_HEIGHT,
  ENCLOSURE_WIDTH,
  ENCLOSURE_X,
  ENCLOSURE_Y,
  getOutboxSlotDiagnostic,
  getOutboxStrokeHalf,
  LATCH_CLOSED_Y,
  PROPOSAL_SHEET_Y,
  TICKET_CORNER,
  TICKET_HEIGHT,
  TICKET_WIDTH,
  TICKET_X,
  TICKET_Y,
} from "../AtomicOutboxTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AtomicOutboxCommit.schema";

type DurableSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getEnclosureCellBounds(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  side: "local" | "outbox",
  bottomY: number,
) {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: ENCLOSURE_WIDTH,
    height: ENCLOSURE_HEIGHT,
    radius: theme.semantic.corner.cell * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: ENCLOSURE_Y,
  });
  const top = Math.max(
    ENCLOSURE_Y + BOX_HALF_STROKE,
    LATCH_CLOSED_Y + getOutboxStrokeHalf(theme, "heavy"),
  );
  const left =
    side === "local"
      ? ENCLOSURE_X + BOX_HALF_STROKE + inset
      : BOUNDARY_X + BOX_HALF_STROKE;
  const right =
    side === "local"
      ? BOUNDARY_X - BOX_HALF_STROKE
      : ENCLOSURE_X + ENCLOSURE_WIDTH - BOX_HALF_STROKE - inset;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottomY - top),
  };
}

function _getTicketInteriorBounds(
  slot: SingleLineTextSlot,
  theme: ResolvedVideoTheme,
) {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: TICKET_WIDTH,
    height: TICKET_HEIGHT,
    radius: TICKET_CORNER * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: TICKET_Y,
  });
  const edgeInset = BOX_HALF_STROKE + inset;
  const left = TICKET_X + edgeInset;
  const right = TICKET_X + TICKET_WIDTH - edgeInset;
  return {
    x: left,
    y: TICKET_Y + BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: TICKET_HEIGHT - BOX_HALF_STROKE * 2,
  };
}

function _buildLocalCopySlot(
  theme: ResolvedVideoTheme,
  key: "before" | "after",
  text: string,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      ATOMIC_OUTBOX_ITEM,
      ["copy", key],
      text,
      100,
      250,
      320,
      12,
      3,
    ),
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("outbox.enclosure", "sketch.box"),
      shapeNeighbor: createOutboxNeighbor("outbox.boundary", "sketch.shape"),
      motionNeighbor: createOutboxNeighbor("outbox.latch", "motion.travel"),
      includeTravel: true,
    }),
  };
  return {
    ...base,
    availableBounds: _getEnclosureCellBounds(
      base,
      theme,
      "local",
      PROPOSAL_SHEET_Y - BOX_HALF_STROKE,
    ),
  };
}

function _buildLocalLiteralSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<{
    slotId: string;
    fieldPath: readonly [string, string];
    text: string;
    y: number;
  }>,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: ATOMIC_OUTBOX_ITEM,
    slotId: spec.slotId,
    fieldPath: spec.fieldPath,
    text: spec.text,
    x: 100,
    y: spec.y,
    width: 320,
  });
  return {
    ...base,
    availableBounds: _getEnclosureCellBounds(
      base,
      theme,
      "local",
      PROPOSAL_SHEET_Y - BOX_HALF_STROKE,
    ),
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("outbox.enclosure", "sketch.box"),
      shapeNeighbor: createOutboxNeighbor("outbox.boundary", "sketch.shape"),
      motionNeighbor: createOutboxNeighbor("outbox.latch", "motion.travel"),
      includeTravel: true,
    }),
  };
}

function _buildTicketPendingSlot(theme: ResolvedVideoTheme): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      ATOMIC_OUTBOX_ITEM,
      [],
      PENDING_DELIVERY_MESSAGE.message,
      552,
      230,
      296,
      14,
      2,
    ),
    slotId: "ticket.pendingLabel",
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("ticket.frame", "sketch.box"),
      shapeNeighbor: createOutboxNeighbor("outbox.boundary", "sketch.shape"),
      motionNeighbor: createOutboxNeighbor("outbox.latch", "motion.travel"),
      includeTravel: true,
    }),
  };
  return {
    ...base,
    availableBounds: _getEnclosureCellBounds(
      base,
      theme,
      "outbox",
      TICKET_Y - BOX_HALF_STROKE,
    ),
  };
}

function _buildTicketLiteralSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<{
    slotId: string;
    fieldPath: readonly [string, string];
    text: string;
    y: number;
  }>,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: ATOMIC_OUTBOX_ITEM,
    slotId: spec.slotId,
    fieldPath: spec.fieldPath,
    text: spec.text,
    x: 552,
    y: spec.y,
    width: 296,
  });
  return {
    ...base,
    availableBounds: _getTicketInteriorBounds(base, theme),
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("ticket.frame", "sketch.box"),
    }),
  };
}

function _buildTicketSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return [
    _buildTicketPendingSlot(theme),
    _buildTicketLiteralSlot(theme, {
      slotId: "change.after.ticket",
      fieldPath: ["change", "after"],
      text: input.change.after,
      y: 315,
    }),
    ...(input.showIdentifier
      ? [
          _buildTicketLiteralSlot(theme, {
            slotId: "change.id.ticket",
            fieldPath: ["change", "id"],
            text: input.change.id,
            y: 350,
          }),
        ]
      : []),
  ];
}

/**
 * Declares local durable state (`copy.before`, `copy.after`, `change.before`,
 * `change.after.local`, `change.id.local`) and committed ticket slots
 * (`ticket.pendingLabel`, `change.after.ticket`, `change.id.ticket`) for
 * `getAtomicOutboxTextSlots`.
 */
export function getAtomicOutboxDurableSlots({
  input,
  theme,
}: Readonly<DurableSlotsOptions>): TextSlot[] {
  const isCommit = input.outcome === "commit";
  return [
    _buildLocalCopySlot(theme, "before", input.copy.before),
    ...(isCommit
      ? [_buildLocalCopySlot(theme, "after", input.copy.after)]
      : []),
    _buildLocalLiteralSlot(theme, {
      slotId: "change.before",
      fieldPath: ["change", "before"],
      text: input.change.before,
      y: 330,
    }),
    ...(isCommit
      ? [
          _buildLocalLiteralSlot(theme, {
            slotId: "change.after.local",
            fieldPath: ["change", "after"],
            text: input.change.after,
            y: 330,
          }),
        ]
      : []),
    ...(input.showIdentifier
      ? [
          _buildLocalLiteralSlot(theme, {
            slotId: "change.id.local",
            fieldPath: ["change", "id"],
            text: input.change.id,
            y: 350,
          }),
        ]
      : []),
    ...(isCommit ? _buildTicketSlots(input, theme) : []),
  ];
}
