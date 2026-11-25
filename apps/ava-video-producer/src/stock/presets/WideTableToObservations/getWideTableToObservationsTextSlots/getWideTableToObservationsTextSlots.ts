import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  WIDE_TABLE_ITEM,
  getWideTableTimelineFromTheme,
} from "../WideTableToObservationsTextGeometry";
import { getWideTableCaptionAndGuideSlots } from "./getWideTableCaptionAndGuideSlots";
import { getWideTableClearanceRelations } from "./getWideTableClearanceRelations";
import { getWideTableStaticSpecs } from "./getWideTableStaticSpecs";
import {
  getWideTableStripEntries,
  type WideStripEntryGroup,
  type WideStripGuideEntry,
  type WideTableBuildContext,
  type WideTableStaticEntry,
} from "./getWideTableStripEntries";
import { getWideTableStripSlots } from "./getWideTableStripSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../WideTableToObservations.schema";

function _createStaticEntries(
  context: Readonly<WideTableBuildContext>,
): WideTableStaticEntry[] {
  return getWideTableStaticSpecs(context).map((spec) => {
    const slot = {
      ...getStockLabelSlot(
        context.theme,
        WIDE_TABLE_ITEM,
        spec.fieldPath,
        spec.text,
        spec.x,
        spec.y,
        spec.width,
        spec.fontSize,
        spec.maxLines,
      ),
      slotId: spec.slotId,
    };
    return {
      spec,
      slot,
      lineBounds: getStockSlotLineBounds(slot),
    };
  });
}

function _createStripGroups(
  context: Readonly<WideTableBuildContext>,
): WideStripEntryGroup[] {
  return context.input.measures.flatMap((_measure, measureIndex) => {
    return context.input.subjects.map((_subject, subjectIndex) => {
      return {
        sourceIndex: measureIndex * 2 + subjectIndex,
        entries: getWideTableStripEntries(context, subjectIndex, measureIndex),
      };
    });
  });
}

function _getGuideEntries(
  stripGroups: readonly WideStripEntryGroup[],
): WideStripGuideEntry[] {
  return stripGroups.flatMap(({ sourceIndex, entries }) => {
    return entries
      .filter((entry) => {
        return !entry.isInsideCard;
      })
      .map((entry) => {
        return { sourceIndex, entry };
      });
  });
}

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
  const context: WideTableBuildContext = {
    input,
    theme,
    timeline: getWideTableTimelineFromTheme(input, theme),
  };
  const staticEntries = _createStaticEntries(context);
  const stripGroups = _createStripGroups(context);
  const guideEntries = _getGuideEntries(stripGroups);
  const slots = [
    ...getWideTableCaptionAndGuideSlots({
      context,
      staticEntries,
      guideEntries,
    }),
    ...getWideTableStripSlots({
      context,
      stripGroups,
      staticEntries,
      guideEntries,
    }),
  ];
  return [...withStockTextClearance(slots, getWideTableClearanceRelations())];
}
