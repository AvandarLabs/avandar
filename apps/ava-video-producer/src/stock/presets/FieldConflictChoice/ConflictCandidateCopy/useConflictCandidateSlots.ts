import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import {
  translateRawConflictSlot,
  translateWrappedConflictSlot,
} from "../FieldConflictTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Translated checked source-label and value slots for a candidate card. */
export type ConflictCandidateSlots = {
  sourceSlot: CheckedWrappedTextSlotContext;
  valueSlot: SingleLineTextSlot;
};

type Args = {
  fieldIndex: number;
  sourceIndex: number;
  contentX: number;
  top: number;
};

/**
 * Reads and translates the checked source-label and value slots for one
 * `ConflictCandidateCopy` card.
 */
export function useConflictCandidateSlots({
  fieldIndex,
  sourceIndex,
  contentX,
  top,
}: Readonly<Args>): ConflictCandidateSlots {
  const prefix = `fields.${fieldIndex}.candidates.${sourceIndex}`;
  const sourceSlot = translateWrappedConflictSlot(
    useStockWrappedTextSlot(`${prefix}.sourceLabel`),
    contentX,
    top + 31,
  );
  const valueSlot = translateRawConflictSlot(
    useStockRawTextSlot(`${prefix}.value`),
    contentX,
    top + 54,
  );
  return { sourceSlot, valueSlot };
}
