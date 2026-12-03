import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getJournalReceiptSchedule,
  getJournalThemeMetrics,
  getJournalTimelineFromTheme,
} from "../JournalReceiptsTextGeometry";
import { getJournalClearanceRelations } from "./getJournalClearanceRelations";
import {
  getJournalBaseCopySlots,
  getJournalCopySlots,
  getJournalPostOpenCaptionBoxes,
  type JournalBuildContext,
} from "./getJournalCopySlots";
import {
  getJournalEntrySlots,
  getJournalReceiptSlots,
} from "./getJournalEntryReceiptSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../JournalReceipts.schema";

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares caption, entry, and mounted receipt text slots for
 * `journal-receipts` when `showLabels` is enabled, or `[]` when hidden.
 */
export function getJournalReceiptsTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const schedule = getJournalReceiptSchedule(input, theme);
  const baseCopySlots = getJournalBaseCopySlots(input, theme);
  const context: JournalBuildContext = {
    input,
    theme,
    schedule,
    timeline: getJournalTimelineFromTheme(input, theme, schedule),
    metrics: getJournalThemeMetrics(theme),
    activeCaptionLineBoxes: getJournalPostOpenCaptionBoxes(baseCopySlots),
  };
  const slots = [
    ...getJournalCopySlots(context, baseCopySlots),
    ...getJournalEntrySlots(context),
    ...getJournalReceiptSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getJournalClearanceRelations(input, schedule),
  ).map(_clampClearedSlot);
}
