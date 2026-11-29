import { propEq } from "@avandar/utils";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { PROPOSAL_WITHDRAWAL_DY } from "../AtomicOutboxTextGeometry";
import { getAtomicOutboxCaptionSlots } from "./getAtomicOutboxCaptionSlots";
import { getAtomicOutboxDurableSlots } from "./getAtomicOutboxDurableSlots";
import { getAtomicOutboxProposalSlots } from "./getAtomicOutboxProposalSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AtomicOutboxCommit.schema";

type AtomicOutboxSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _clampSlotForWithdrawal(
  slot: TextSlot,
  outcomeId: "labels.committed" | "labels.aborted",
  journalYMax: number,
  outcomeYMin: number,
): TextSlot {
  if (slot.slotId === "proposal.journal.id" && slot.availableBounds) {
    const top = slot.availableBounds.y;
    const bottom = Math.min(
      top + slot.availableBounds.height,
      outcomeYMin - PROPOSAL_WITHDRAWAL_DY,
    );
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        height: Math.max(0.01, bottom - top),
      },
    };
  }
  if (slot.slotId === outcomeId && slot.availableBounds) {
    const bottom = slot.availableBounds.y + slot.availableBounds.height;
    const top = Math.max(
      slot.availableBounds.y,
      journalYMax + PROPOSAL_WITHDRAWAL_DY,
    );
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        y: top,
        height: Math.max(0.01, bottom - top),
      },
    };
  }
  return slot;
}

function _applyWithdrawalClearance(
  slots: readonly TextSlot[],
  outcomeId: "labels.committed" | "labels.aborted",
): TextSlot[] {
  const journalIdSlot = slots.find(propEq("slotId", "proposal.journal.id"));
  const outcomeSlot = slots.find((slot) => {
    return slot.slotId === outcomeId;
  });
  if (!journalIdSlot || !outcomeSlot || outcomeSlot.policy === "single-line") {
    return [...slots];
  }
  const journalPaint = getStockTextPaint(journalIdSlot);
  const outcomePaint = getStockTextPaint(outcomeSlot);
  if (!journalPaint || !outcomePaint) {
    return [...slots];
  }
  const overlapsX = getStockSlotLineBounds(outcomeSlot).some((line) => {
    return line.xMax > journalPaint.xMin && line.xMin < journalPaint.xMax;
  });
  if (!overlapsX) {
    return [...slots];
  }
  return slots.map((slot) => {
    return _clampSlotForWithdrawal(
      slot,
      outcomeId,
      journalPaint.yMax,
      outcomePaint.yMin,
    );
  });
}

function _buildLeftColumnCommitRelations(
  showId: boolean,
): StockTextNeighbors[] {
  const belowId = showId ? ["change.id.local"] : [];
  return [
    {
      slotId: "copy.after",
      above: ["labels.local"],
      below: ["change.after.local", ...belowId],
    },
    {
      slotId: "change.after.local",
      above: ["copy.after", "labels.local"],
      below: belowId,
    },
  ];
}

function _buildLeftColumnRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const isCommit = input.outcome === "commit";
  const showId = input.showIdentifier;
  const belowId = showId ? ["change.id.local"] : [];
  const commitCopies = isCommit ? ["copy.after", "change.after.local"] : [];
  return [
    {
      slotId: "labels.local",
      below: ["copy.before", "change.before", ...commitCopies, ...belowId],
    },
    {
      slotId: "copy.before",
      above: ["labels.local"],
      below: ["change.before", ...belowId],
    },
    {
      slotId: "change.before",
      above: ["copy.before", "labels.local"],
      below: belowId,
    },
    ...(isCommit ? _buildLeftColumnCommitRelations(showId) : []),
    ...(showId
      ? [
          {
            slotId: "change.id.local",
            above: [
              "change.before",
              "copy.before",
              ...commitCopies,
              "labels.local",
            ],
          },
        ]
      : []),
  ];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const isCommit = input.outcome === "commit";
  return [
    { slotId: "copy.context", below: ["change.recordLabel"] },
    { slotId: "change.recordLabel", above: ["copy.context"] },
    ..._buildLeftColumnRelations(input),
    ...(isCommit
      ? [
          { slotId: "labels.outbox", below: ["ticket.pendingLabel"] },
          { slotId: "ticket.pendingLabel", above: ["labels.outbox"] },
          ...(input.showIdentifier
            ? [
                {
                  slotId: "change.after.ticket",
                  below: ["change.id.ticket"],
                },
                {
                  slotId: "change.id.ticket",
                  above: ["change.after.ticket"],
                },
              ]
            : []),
        ]
      : []),
    {
      slotId: "proposal.local.pending",
      below: ["proposal.local.after"],
    },
    {
      slotId: "proposal.local.after",
      above: ["proposal.local.pending"],
    },
    {
      slotId: "proposal.journal.pending",
      below: ["proposal.journal.after"],
    },
    {
      slotId: "proposal.journal.after",
      above: ["proposal.journal.pending"],
    },
  ];
}

/**
 * Declares every `AtomicOutboxCommit` caption, durable state, ticket, and
 * proposal text slot for `atomicOutboxCommitContract` and
 * `AtomicOutboxCommit`.
 */
export function getAtomicOutboxTextSlots({
  input,
  theme,
}: Readonly<AtomicOutboxSlotContext>): readonly TextSlot[] {
  const rawSlots: TextSlot[] = [
    ...getAtomicOutboxCaptionSlots({ input, theme }),
    ...getAtomicOutboxDurableSlots({ input, theme }),
    ...getAtomicOutboxProposalSlots({ input, theme }),
  ];
  const outcomeId =
    input.outcome === "commit" ? "labels.committed" : "labels.aborted";
  const withdrawalCleared = _applyWithdrawalClearance(rawSlots, outcomeId);
  return withStockTextClearance(withdrawalCleared, _buildRelations(input));
}
