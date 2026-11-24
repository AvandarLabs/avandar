import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { ProseSemanticRoles } from "../ProseSemanticRoles";
import { getProseHeadingSlots } from "./getProseHeadingSlots";
import { getProseObservationSlots } from "./getProseObservationSlots";
import {
  applyProseSentenceUnderlineBounds,
  getProseSentenceSlot,
} from "./getProseSentenceSlot";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProseMeasurementLedger.schema";

type ProseLedgerSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _buildObservationRelations(): StockTextNeighbors[] {
  return ProseSemanticRoles.values.flatMap((role): StockTextNeighbors[] => {
    return [
      {
        slotId: `observations.${role}.label`,
        below: [`observations.${role}.value`],
      },
      {
        slotId: `observations.${role}.movingLabel`,
        above: ["copy.context", "copy.source", "sentence"],
      },
      {
        slotId: `observations.${role}.value`,
        above: [`observations.${role}.label`],
      },
    ];
  });
}

function _buildRelations(): StockTextNeighbors[] {
  const movingIds = ProseSemanticRoles.values.map((role) => {
    return `observations.${role}.movingLabel`;
  });
  return [
    {
      slotId: "copy.context",
      below: ["copy.source", "sentence", ...movingIds, "copy.result"],
    },
    {
      slotId: "copy.source",
      above: ["copy.context"],
      below: ["sentence", ...movingIds, "copy.result"],
    },
    {
      slotId: "sentence",
      above: ["copy.context", "copy.source"],
      below: [...movingIds, "copy.result"],
    },
    {
      slotId: "copy.result",
      above: ["copy.context", "copy.source", "sentence"],
    },
    { slotId: "method", right: ["reviewState"] },
    { slotId: "reviewState", left: ["method"] },
    ..._buildObservationRelations(),
  ];
}

function _clampBelowUnderline(
  slot: TextSlot,
  underlinedBottomY: number | undefined,
): TextSlot {
  if (
    underlinedBottomY === undefined ||
    !slot.availableBounds ||
    (!slot.slotId.endsWith(".movingLabel") && slot.slotId !== "copy.result")
  ) {
    return slot;
  }
  const bottom = slot.availableBounds.y + slot.availableBounds.height;
  const clampedTop = Math.max(slot.availableBounds.y, underlinedBottomY);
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
 * Declares every `ProseMeasurementLedger` heading, measured sentence, and
 * observation slot for `proseMeasurementLedgerContract` and
 * `ProseMeasurementLedger`.
 */
export function getProseLedgerTextSlots({
  input,
  theme,
}: Readonly<ProseLedgerSlotContext>): readonly TextSlot[] {
  const headings = getProseHeadingSlots({ input, theme });
  const sentence = getProseSentenceSlot({ input, theme });
  const observations = getProseObservationSlots({ input, theme });
  const ordered = [
    headings[0],
    headings[1],
    sentence,
    headings[2],
    headings[3],
    headings[4],
    ...observations,
  ];
  const cleared = withStockTextClearance(ordered, _buildRelations());
  const clearedSentence = cleared[2];
  const underlineResult =
    clearedSentence.policy === "single-line"
      ? { slot: clearedSentence, underlinedBottomY: undefined }
      : applyProseSentenceUnderlineBounds(clearedSentence, input);
  return cleared.map((slot, index) => {
    if (index === 2) {
      return underlineResult.slot;
    }
    return _clampBelowUnderline(slot, underlineResult.underlinedBottomY);
  });
}
