import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import {
  translateRawDuplicateSlot,
  translateWrappedDuplicateSlot,
} from "./DuplicateReviewTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Translated label and comparison-value slots for one candidate card. */
export type DuplicateCandidateSlots = {
  labelSlot: CheckedWrappedTextSlotContext;
  valueSlot: SingleLineTextSlot;
};

type Args = {
  groupIndex: number;
  recordIndex: number;
  x: number;
  y: number;
  width: number;
};

/**
 * Reads and translates the checked label and literal comparison-value slots
 * for `DuplicateCandidateCopy`.
 */
export function useDuplicateCandidateSlots({
  groupIndex,
  recordIndex,
  x,
  y,
  width,
}: Readonly<Args>): DuplicateCandidateSlots {
  const prefix = `groups.${groupIndex}.records.${recordIndex}`;
  const labelSlot = translateWrappedDuplicateSlot(
    useStockWrappedTextSlot(`${prefix}.label`),
    x + 4,
    y + 18,
    width - 8,
  );
  const valueSlot = translateRawDuplicateSlot(
    useStockRawTextSlot(`${prefix}.comparisonValue`),
    x + 3,
    y + 76,
  );
  return { labelSlot, valueSlot };
}
