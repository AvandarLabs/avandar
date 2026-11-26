import { propEq, propIsInArray } from "@avandar/utils";
import {
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import { STRATIFIED_SPATIAL_SAMPLE_ITEM } from "../StratifiedSpatialSampleTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StratifiedSpatialSample.schema";

/** Circular badge bounds enclosing a stroked site key number. */
export type StratifiedKeyBadge = {
  cx: number;
  cy: number;
  radius: number;
  stroke: number;
};

/** Unfinalized stratified sample slot with optional badge/role metadata. */
export type StratifiedBaseSlotEntry = {
  slot: TextSlot;
  badge?: StratifiedKeyBadge;
  isQuestionRole?: boolean;
};

function _getStratumEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  return input.strata.flatMap((stratum, index) => {
    const eligible = input.sites.filter(propEq("stratumId", stratum.id));
    const selected = eligible.filter(
      propIsInArray("id", input.selectedSiteIds),
    );
    const labelX = 60 + index * 230;
    const keySlot = getStockRawSlot(theme, {
      item: STRATIFIED_SPATIAL_SAMPLE_ITEM,
      slotId: `strata.${index}.key`,
      fieldPath: ["strata", index],
      text: String(index + 1),
      x: 40 + index * 230,
      y: 88,
      width: 20,
      roleName: "data",
      nativeAttributes: true,
    });
    const calloutSlot = getStockRawSlot(theme, {
      item: STRATIFIED_SPATIAL_SAMPLE_ITEM,
      slotId: `strata.${index}.calloutKey`,
      fieldPath: ["strata", index],
      text: String(index + 1),
      x: 70 + index * 120,
      y: 468,
      width: 40,
      anchor: "middle",
      roleName: "data",
      nativeAttributes: true,
    });
    const labelSlot = getStockLabelSlot(
      theme,
      STRATIFIED_SPATIAL_SAMPLE_ITEM,
      ["strata", index, "label"],
      stratum.label,
      labelX,
      88,
      195,
      12,
      3,
    );
    const fractionSlot = {
      ...getStockLabelSlot(
        theme,
        STRATIFIED_SPATIAL_SAMPLE_ITEM,
        ["strata", index],
        `${selected.length} / ${eligible.length}`,
        labelX,
        145,
        180,
        20,
        1,
      ),
      slotId: `strata.${index}.fraction`,
    };
    return [
      { slot: keySlot },
      { slot: labelSlot },
      { slot: fractionSlot },
      { slot: calloutSlot },
    ];
  });
}

function _getSiteEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  const selectedIds = new Set(input.selectedSiteIds);
  return input.sites.flatMap((site, index) => {
    const railY = 162 + index * 26;
    const showLabel = input.showUnselectedLabels || selectedIds.has(site.id);
    const keyEntry: StratifiedBaseSlotEntry = {
      slot: getStockRawSlot(theme, {
        item: STRATIFIED_SPATIAL_SAMPLE_ITEM,
        slotId: `sites.${index}.key`,
        fieldPath: ["sites", index],
        text: String(index + 1),
        x: 638,
        y: railY + 4,
        width: 18,
        anchor: "middle",
        roleName: "data",
        nativeAttributes: true,
      }),
      badge: { cx: 638, cy: railY, radius: 9, stroke: 0.5 },
    };
    const labelEntries: StratifiedBaseSlotEntry[] = showLabel
      ? [
          {
            slot: getStockLabelSlot(
              theme,
              STRATIFIED_SPATIAL_SAMPLE_ITEM,
              ["sites", index, "label"],
              site.label,
              660,
              railY + 4,
              282,
              12,
              1,
            ),
          },
        ]
      : [];
    return [keyEntry, ...labelEntries];
  });
}

function _getCopyAndCountEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  const selectedCount = input.selectedSiteIds.length;
  const eligibleCount = input.sites.length;
  const copySlots: StratifiedBaseSlotEntry[] = [
    {
      slot: getStockLabelSlot(
        theme,
        STRATIFIED_SPATIAL_SAMPLE_ITEM,
        ["copy", "context"],
        input.copy.context,
        40,
        36,
        880,
        18,
        2,
      ),
    },
    {
      slot: getStockLabelSlot(
        theme,
        STRATIFIED_SPATIAL_SAMPLE_ITEM,
        ["copy", "selected"],
        input.copy.selected,
        40,
        490,
        290,
        12,
        3,
      ),
    },
    {
      slot: getStockLabelSlot(
        theme,
        STRATIFIED_SPATIAL_SAMPLE_ITEM,
        ["copy", "eligible"],
        input.copy.eligible,
        350,
        490,
        290,
        12,
        3,
      ),
    },
    {
      slot: getStockLabelSlot(
        theme,
        STRATIFIED_SPATIAL_SAMPLE_ITEM,
        ["copy", "unsampled"],
        input.copy.unsampled,
        660,
        490,
        290,
        12,
        3,
      ),
    },
    {
      slot: getStockLabelSlot(
        theme,
        STRATIFIED_SPATIAL_SAMPLE_ITEM,
        ["copy", "unit"],
        input.copy.unit,
        40,
        578,
        880,
        12,
        1,
      ),
    },
  ];
  const countSpecs = [
    {
      slotId: "counts.selected",
      fieldPath: ["selectedSiteIds"] as const,
      quantity: selectedCount,
    },
    {
      slotId: "counts.eligible",
      fieldPath: ["sites"] as const,
      quantity: eligibleCount,
    },
    {
      slotId: "counts.unsampled",
      fieldPath: ["sites"] as const,
      quantity: eligibleCount - selectedCount,
    },
  ];
  const countEntries: StratifiedBaseSlotEntry[] = countSpecs.map(
    ({ slotId, fieldPath, quantity }, index) => {
      const slot: SingleLineTextSlot = {
        ...getStockRawSlot(theme, {
          item: STRATIFIED_SPATIAL_SAMPLE_ITEM,
          slotId,
          fieldPath,
          text: String(quantity),
          x: 40 + index * 310,
          y: 552,
          width: 290,
          roleName: "question",
        }),
        envelopeTexts: Array.from(
          { length: quantity + 1 },
          (_unused, value) => {
            return String(value);
          },
        ),
      };
      return { slot, isQuestionRole: true };
    },
  );
  return [...copySlots, ...countEntries];
}

/**
 * Declares all unfinalized context, stratum, callout, site, summary, count,
 * and unit slot entries for `stratified-spatial-sample`.
 */
export function getStratifiedBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  return [
    ..._getStratumEntries(input, theme),
    ..._getSiteEntries(input, theme),
    ..._getCopyAndCountEntries(input, theme),
  ];
}
