import { useContext } from "react";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Checked slot bundle returned for `LockOperation`. */
export type LockOperationSlots = {
  slots: readonly TextSlot[];
  labelSlots: readonly [
    CheckedWrappedTextSlotContext,
    CheckedWrappedTextSlotContext,
  ];
  idSlots: readonly [SingleLineTextSlot, SingleLineTextSlot];
};

/**
 * Reads checked request-tile and operation text slots from context for
 * `LockOperation`.
 */
export function useLockOperationSlots(index: number): LockOperationSlots {
  const slots = useContext(StockTextSlotsContext) ?? [];
  const labelSlots = [
    useStockWrappedTextSlot(`operations.${index}.requests.0.label`),
    useStockWrappedTextSlot(`operations.${index}.requests.1.label`),
  ] as const;
  const idSlots = [
    useStockRawTextSlot(`operations.${index}.requests.0.id`),
    useStockRawTextSlot(`operations.${index}.requests.1.id`),
  ] as const;
  return { slots, labelSlots, idSlots };
}
