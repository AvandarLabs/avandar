import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import { getWideTableTimelineFromTheme } from "../WideTableToObservationsTextGeometry";
import { getWideTableCaptionAndGuideSlots } from "./getWideTableCaptionAndGuideSlots";
import { getWideTableClearanceRelations } from "./getWideTableClearanceRelations";
import { getWideTableStripSlots } from "./getWideTableStripSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../WideTableToObservations.schema";

/**
 * Declares every caption, heading, ledger, source-guide, and strip text slot
 * for `wide-table-to-observations` with full-timeline 2D obstacle bounds.
 */
export function getWideTableToObservationsTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context = {
    input,
    theme,
    timeline: getWideTableTimelineFromTheme(input, theme),
  };
  const slots = [
    ...getWideTableCaptionAndGuideSlots(context),
    ...getWideTableStripSlots(context),
  ];
  return [...withStockTextClearance(slots, getWideTableClearanceRelations())];
}
