import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { CONTACT_OVERLAP_ITEM } from "../ContactWindowOverlapTextGeometry";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ContactWindowOverlap.schema";
import type { ContactSlotContext } from "./getContactSettingAndAxisSlots";

function _createRibbonSlot(
  context: Readonly<ContactSlotContext>,
  record: Readonly<Input["records"][number]>,
  index: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      CONTACT_OVERLAP_ITEM,
      ["records", index, "label"],
      record.label,
      70,
      215 + index * 45 - 3,
      195,
      12,
      3,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Declares visible presence-ribbon label slots for contact overlap. */
export function getContactRibbonSlots(
  context: Readonly<ContactSlotContext>,
): WrappedTextSlot[] {
  const { input, timeline } = context;
  return input.records.flatMap((record, index) => {
    const visible = timeline.some((pose) => {
      return pose.ribbonVisible[index];
    });
    return visible ? [_createRibbonSlot(context, record, index)] : [];
  });
}
