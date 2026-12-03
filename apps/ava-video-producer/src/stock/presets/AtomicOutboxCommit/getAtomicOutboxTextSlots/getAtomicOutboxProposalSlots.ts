import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  ATOMIC_OUTBOX_ITEM,
  BOUNDARY_X,
  BOX_HALF_STROKE,
  COMMIT_STAMP_RADIUS,
  COMMIT_STAMP_RIGHT_X,
  COMMIT_STAMP_Y,
  createOutboxNeighbor,
  ENCLOSURE_HEIGHT,
  ENCLOSURE_WIDTH,
  ENCLOSURE_X,
  ENCLOSURE_Y,
  getOutboxSlotDiagnostic,
  getOutboxStrokeHalf,
  PROPOSAL_BAR_Y,
  PROPOSAL_JOURNAL_X,
  PROPOSAL_LOCAL_X,
  PROPOSAL_SHEET_HEIGHT,
  PROPOSAL_SHEET_WIDTH,
  PROPOSAL_SHEET_Y,
  PROPOSAL_WITHDRAWAL_DY,
} from "../AtomicOutboxTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AtomicOutboxCommit.schema";

type ProposalSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getEnclosureCornerInset(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
): number {
  return getRoundedRectInsetFromTextSlot({
    slot,
    width: ENCLOSURE_WIDTH,
    height: ENCLOSURE_HEIGHT,
    radius: theme.semantic.corner.cell * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: ENCLOSURE_Y,
  });
}

function _getProposalSheetBounds(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  side: "local" | "journal",
  sheetX: number,
) {
  const sheetInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: PROPOSAL_SHEET_WIDTH,
    height: PROPOSAL_SHEET_HEIGHT,
    radius: theme.semantic.corner.chip * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: PROPOSAL_SHEET_Y,
  });
  const enclosureInset = _getEnclosureCornerInset(slot, theme);
  const edgeInset = BOX_HALF_STROKE + sheetInset;
  const left =
    side === "local"
      ? Math.max(
          sheetX + edgeInset,
          ENCLOSURE_X + BOX_HALF_STROKE + enclosureInset,
        )
      : sheetX + edgeInset;
  const right =
    side === "journal"
      ? Math.min(
          sheetX + PROPOSAL_SHEET_WIDTH - edgeInset,
          ENCLOSURE_X + ENCLOSURE_WIDTH - BOX_HALF_STROKE - enclosureInset,
        )
      : sheetX + PROPOSAL_SHEET_WIDTH - edgeInset;
  const top = PROPOSAL_SHEET_Y + BOX_HALF_STROKE;
  const bottom = Math.min(
    PROPOSAL_SHEET_Y + PROPOSAL_SHEET_HEIGHT - BOX_HALF_STROKE,
    PROPOSAL_BAR_Y - getOutboxStrokeHalf(theme, "default"),
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getJournalIdBounds(
  base: SingleLineTextSlot,
  isCommit: boolean,
  theme: ResolvedVideoTheme,
) {
  const enclosureInset = _getEnclosureCornerInset(base, theme);
  const paint = getStockTextPaint(base);
  const overlapsStampY =
    isCommit &&
    paint !== undefined &&
    paint.yMax + PROPOSAL_WITHDRAWAL_DY >=
      COMMIT_STAMP_Y - COMMIT_STAMP_RADIUS &&
    paint.yMin <= COMMIT_STAMP_Y + COMMIT_STAMP_RADIUS;
  const left = BOUNDARY_X + BOX_HALF_STROKE;
  const right = Math.min(
    ENCLOSURE_X + ENCLOSURE_WIDTH - BOX_HALF_STROKE - enclosureInset,
    overlapsStampY
      ? COMMIT_STAMP_RIGHT_X - COMMIT_STAMP_RADIUS
      : ENCLOSURE_X + ENCLOSURE_WIDTH,
  );
  const top = Math.max(
    PROPOSAL_SHEET_Y + PROPOSAL_SHEET_HEIGHT + BOX_HALF_STROKE,
    PROPOSAL_BAR_Y + getOutboxStrokeHalf(theme, "default"),
  );
  const bottom = ENCLOSURE_Y + ENCLOSURE_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildJournalIdSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const isCommit = input.outcome === "commit";
  const base = getLiteralDataTextSlot({
    theme,
    item: ATOMIC_OUTBOX_ITEM,
    slotId: "proposal.journal.id",
    fieldPath: ["change", "id"],
    text: input.change.id,
    x: PROPOSAL_JOURNAL_X + 12,
    y: 491,
    width: 296,
  });
  return {
    ...base,
    availableBounds: _getJournalIdBounds(base, isCommit, theme),
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor("outbox.enclosure", "sketch.box"),
      shapeNeighbor: createOutboxNeighbor(
        "proposal.journal.progressBar",
        "sketch.shape",
      ),
      motionNeighbor: createOutboxNeighbor(
        "proposal.journal.sheet",
        "motion.travel",
      ),
      includeTravel: true,
      includeEntrance: isCommit,
    }),
  };
}

function _buildProposalPendingSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  side: "local" | "journal",
  sheetX: number,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      ATOMIC_OUTBOX_ITEM,
      ["labels", "pending"],
      input.labels.pending,
      sheetX + 12,
      402,
      296,
      12,
      3,
    ),
    slotId: `proposal.${side}.pending`,
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor(`proposal.${side}.sheet`, "sketch.box"),
      shapeNeighbor: createOutboxNeighbor(
        `proposal.${side}.progressBar`,
        "sketch.shape",
      ),
      motionNeighbor: createOutboxNeighbor(
        `proposal.${side}.sheet`,
        "motion.travel",
      ),
      includeTravel: true,
    }),
  };
  return {
    ...base,
    availableBounds: _getProposalSheetBounds(base, theme, side, sheetX),
  };
}

function _buildProposalAfterSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  side: "local" | "journal",
  sheetX: number,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: ATOMIC_OUTBOX_ITEM,
    slotId: `proposal.${side}.after`,
    fieldPath: ["change", "after"],
    text: input.change.after,
    x: sheetX + 12,
    y: 455,
    width: 296,
  });
  return {
    ...base,
    availableBounds: _getProposalSheetBounds(base, theme, side, sheetX),
    ...getOutboxSlotDiagnostic({
      theme,
      boxNeighbor: createOutboxNeighbor(`proposal.${side}.sheet`, "sketch.box"),
      shapeNeighbor: createOutboxNeighbor(
        `proposal.${side}.progressBar`,
        "sketch.shape",
      ),
      motionNeighbor: createOutboxNeighbor(
        `proposal.${side}.sheet`,
        "motion.travel",
      ),
      includeTravel: true,
    }),
  };
}

function _buildSideProposalSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  side: "local" | "journal",
): TextSlot[] {
  const sheetX = side === "local" ? PROPOSAL_LOCAL_X : PROPOSAL_JOURNAL_X;
  return [
    _buildProposalPendingSlot(input, theme, side, sheetX),
    _buildProposalAfterSlot(input, theme, side, sheetX),
    ...(side === "journal" && input.showIdentifier
      ? [_buildJournalIdSlot(input, theme)]
      : []),
  ];
}

/**
 * Declares provisional proposal slots (`proposal.local.*` and
 * `proposal.journal.*`) for `getAtomicOutboxTextSlots`.
 */
export function getAtomicOutboxProposalSlots({
  input,
  theme,
}: Readonly<ProposalSlotsOptions>): TextSlot[] {
  return [
    ..._buildSideProposalSlots(input, theme, "local"),
    ..._buildSideProposalSlots(input, theme, "journal"),
  ];
}
