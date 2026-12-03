import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import {
  translateRawSpineSlot,
  translateWrappedSpineSlot,
} from "./EntitySpineTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Translated label and literal ID slots for one entity spine row. */
export type SpineRowSlots = {
  labelSlot: CheckedWrappedTextSlotContext;
  idSlot: SingleLineTextSlot;
};

/**
 * Reads and translates the checked label and literal entity ID slots for
 * `EntitySpineRow`.
 */
export function useSpineRowSlots(
  index: number,
  pose: Readonly<{ x: number; y: number }>,
): SpineRowSlots {
  const labelSlot = translateWrappedSpineSlot(
    useStockWrappedTextSlot(`entities.${index}.label`),
    pose.x + 15,
    pose.y + 18,
  );
  const idSlot = translateRawSpineSlot(
    useStockRawTextSlot(`entities.${index}.id`),
    pose.x + 15,
    pose.y + 75,
  );
  return { labelSlot, idSlot };
}
