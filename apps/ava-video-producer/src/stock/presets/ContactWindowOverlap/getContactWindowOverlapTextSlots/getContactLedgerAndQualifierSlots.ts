import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CONTACT_OVERLAP_ITEM,
  getContactOverlapCounts,
} from "../ContactWindowOverlapTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ContactSlotContext } from "./getContactSettingAndAxisSlots";

const LEDGER_KEYS = ["overlap", "none", "unknown"] as const;

function _createLedgerCountSlot(
  context: Readonly<ContactSlotContext>,
  index: number,
  count: number,
): SingleLineTextSlot {
  const { input, theme } = context;
  return getStockRawSlot(theme, {
    item: CONTACT_OVERLAP_ITEM,
    slotId: `ledger.${index}.count`,
    fieldPath: ["records"],
    text: `${count}/${input.records.length}`,
    x: 32 + index * 305,
    y: 490,
    width: 280,
    anchor: "start",
    roleName: "body",
    nativeAttributes: true,
    availableBounds: STOCK_TEXT_CANVAS,
  });
}

function _createLedgerLabelSlot(
  context: Readonly<ContactSlotContext>,
  key: (typeof LEDGER_KEYS)[number],
  index: number,
): WrappedTextSlot {
  const { input, theme } = context;
  return {
    ...getStockLabelSlot(
      theme,
      CONTACT_OVERLAP_ITEM,
      ["copy", key],
      input.copy[key],
      32 + index * 305,
      520,
      280,
      12,
      3,
    ),
    slotId: `ledger.${index}.label`,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createQualifierSlot(
  theme: ResolvedVideoTheme,
  text: string,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      CONTACT_OVERLAP_ITEM,
      ["copy", "qualifier"],
      text,
      32,
      585,
      890,
      12,
      1,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Declares ledger count/label slots and the bottom qualifier slot. */
export function getContactLedgerAndQualifierSlots(
  context: Readonly<ContactSlotContext>,
): TextSlot[] {
  const { input, theme, timeline } = context;
  const hasLedger = timeline.some((pose) => {
    return pose.ledgerVisible;
  });
  const counts = getContactOverlapCounts(input);
  const ledgerSlots: TextSlot[] = hasLedger
    ? LEDGER_KEYS.flatMap((key, index) => {
        const countSlot = input.showOverlapFractions
          ? [_createLedgerCountSlot(context, index, counts[index])]
          : [];
        return [_createLedgerLabelSlot(context, key, index), ...countSlot];
      })
    : [];
  return [...ledgerSlots, _createQualifierSlot(theme, input.copy.qualifier)];
}
