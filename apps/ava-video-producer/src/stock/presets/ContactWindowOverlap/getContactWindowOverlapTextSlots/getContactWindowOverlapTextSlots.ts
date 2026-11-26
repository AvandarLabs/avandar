import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getContactThemeMetrics,
  getContactTimelineFromTheme,
} from "../ContactWindowOverlapTextGeometry";
import { clearContactTextSlots } from "./clearContactTextSlots";
import { getContactClearanceRelations } from "./getContactClearanceRelations";
import { getContactLedgerAndQualifierSlots } from "./getContactLedgerAndQualifierSlots";
import { getContactRibbonSlots } from "./getContactRibbonSlots";
import { getContactSettingAndAxisSlots } from "./getContactSettingAndAxisSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ContactWindowOverlap.schema";

type ContactSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

/**
 * Declares every painted text slot in `contact-window-overlap` from authored
 * input and resolved theme tokens without React or motion hooks.
 */
export function getContactWindowOverlapTextSlots({
  input,
  theme,
}: Readonly<ContactSlotsOptions>): TextSlot[] {
  const metrics = getContactThemeMetrics(input, theme);
  const timeline = getContactTimelineFromTheme(input, theme);
  const context = { input, theme, metrics, timeline };
  const rawSlots = [
    ...getContactSettingAndAxisSlots(context),
    ...getContactRibbonSlots(context),
    ...getContactLedgerAndQualifierSlots(context),
  ];
  const visibleRecords = input.records.flatMap((_record, index) => {
    return timeline.some((pose) => {
      return pose.ribbonVisible[index];
    })
      ? [index]
      : [];
  });
  const hasLedger = timeline.some((pose) => {
    return pose.ledgerVisible;
  });
  const clearedByText = withStockTextClearance(
    rawSlots,
    getContactClearanceRelations(input, { visibleRecords, hasLedger }),
  );
  return clearContactTextSlots(clearedByText, context);
}
