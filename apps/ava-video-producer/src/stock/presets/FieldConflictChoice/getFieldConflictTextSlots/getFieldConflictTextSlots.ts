import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getFieldConflictCandidateSlots } from "./getFieldConflictCandidateSlots";
import {
  buildFieldConflictTitleSlot,
  getFieldConflictHeadingSlots,
} from "./getFieldConflictHeadingSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FieldConflictChoice.schema";

type FieldConflictSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _clampBottom(slot: TextSlot, limitY: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const top = slot.availableBounds.y;
  const bottom = Math.min(top + slot.availableBounds.height, limitY);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      height: Math.max(0.01, bottom - top),
    },
  };
}

function _clampTop(slot: TextSlot, limitY: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const bottom = slot.availableBounds.y + slot.availableBounds.height;
  const top = Math.max(slot.availableBounds.y, limitY);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      y: top,
      height: Math.max(0.01, bottom - top),
    },
  };
}

function _clampPairVertically(
  upper: TextSlot,
  lower: TextSlot,
): [TextSlot, TextSlot] {
  const upperPaint = getStockTextPaint(upper);
  const lowerPaint = getStockTextPaint(lower);
  if (!upperPaint || !lowerPaint || upper.policy === "single-line") {
    return [upper, lower];
  }
  const overlapsX = getStockSlotLineBounds(upper).some((line) => {
    return line.xMax > lowerPaint.xMin && line.xMin < lowerPaint.xMax;
  });
  if (!overlapsX) {
    return [upper, lower];
  }
  return [
    _clampBottom(upper, lowerPaint.yMin),
    _clampTop(lower, upperPaint.yMax),
  ];
}

function _applyInterFieldStatusClearance(
  slots: readonly TextSlot[],
  input: Readonly<Input>,
): TextSlot[] {
  const byId = new Map(
    slots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  input.fields.slice(0, -1).forEach((_, fieldIndex) => {
    const statusSlot = byId.get(`fields.${fieldIndex}.status`);
    const nextLabelSlot = byId.get(`fields.${fieldIndex + 1}.label`);
    if (!statusSlot || !nextLabelSlot) {
      return;
    }
    const [updatedStatus, updatedNextLabel] = _clampPairVertically(
      statusSlot,
      nextLabelSlot,
    );
    byId.set(updatedStatus.slotId, updatedStatus);
    byId.set(updatedNextLabel.slotId, updatedNextLabel);
  });
  return slots.map((slot) => {
    return byId.get(slot.slotId) ?? slot;
  });
}

function _buildCandidateRelations(
  fieldIndex: number,
  sourceIndex: number,
  isResolved: boolean,
): StockTextNeighbors[] {
  const prefix = `fields.${fieldIndex}.candidates.${sourceIndex}`;
  const heading = `${prefix}.heading`;
  const sourceLabel = `${prefix}.sourceLabel`;
  const value = `${prefix}.value`;
  if (!isResolved) {
    return [
      { slotId: sourceLabel, below: [value] },
      { slotId: value, above: [sourceLabel] },
    ];
  }
  return [
    { slotId: heading, below: [sourceLabel, value] },
    { slotId: sourceLabel, above: [heading], below: [value] },
    { slotId: value, above: [sourceLabel, heading] },
  ];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const top: StockTextNeighbors[] = [
    { slotId: "recordTitle", below: ["fields.0.label"] },
    { slotId: "fields.0.label", above: ["recordTitle"] },
  ];
  const candidates = input.fields.flatMap((field, fieldIndex) => {
    const isResolved = field.chosenSourceId !== null;
    return input.sources.flatMap((_, sourceIndex) => {
      return _buildCandidateRelations(fieldIndex, sourceIndex, isResolved);
    });
  });
  return [...top, ...candidates];
}

/**
 * Declares every `FieldConflictChoice` title, field label, status caption, and
 * candidate card slot for `fieldConflictChoiceContract` and
 * `FieldConflictChoice`.
 */
export function getFieldConflictTextSlots({
  input,
  theme,
}: Readonly<FieldConflictSlotContext>): readonly TextSlot[] {
  const rawSlots: TextSlot[] = [
    buildFieldConflictTitleSlot({ input, theme }),
    ...input.fields.flatMap((field, fieldIndex) => {
      return [
        ...getFieldConflictHeadingSlots(input, fieldIndex, theme),
        ...getFieldConflictCandidateSlots(input, field, fieldIndex, theme),
      ];
    }),
  ];
  const statusCleared = _applyInterFieldStatusClearance(rawSlots, input);
  return withStockTextClearance(statusCleared, _buildRelations(input));
}
