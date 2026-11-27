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
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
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
  usesEntranceCount?: boolean;
};

type CopyTuple = readonly [
  ReadonlyArray<string | number>,
  string,
  number,
  number,
  number,
  FitTextSize,
  number,
];

function _createStratumKeyAndCallout(
  index: number,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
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
  return [{ slot: keySlot }, { slot: calloutSlot }];
}

function _createOneStratumEntries(
  input: Readonly<Input>,
  stratum: Readonly<Input["strata"][number]>,
  index: number,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  const eligible = input.sites.filter(propEq("stratumId", stratum.id));
  const selected = eligible.filter(propIsInArray("id", input.selectedSiteIds));
  const labelX = 60 + index * 230;
  const [keyEntry, calloutEntry] = _createStratumKeyAndCallout(index, theme);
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
  return [keyEntry, { slot: labelSlot }, { slot: fractionSlot }, calloutEntry];
}

function _getStratumEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  return input.strata.flatMap((stratum, index) => {
    return _createOneStratumEntries(input, stratum, index, theme);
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

function _getCopyEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  const rows: readonly CopyTuple[] = [
    [["copy", "context"], input.copy.context, 40, 36, 880, 18, 2],
    [["copy", "selected"], input.copy.selected, 40, 490, 290, 12, 3],
    [["copy", "eligible"], input.copy.eligible, 350, 490, 290, 12, 3],
    [["copy", "unsampled"], input.copy.unsampled, 660, 490, 290, 12, 3],
    [["copy", "unit"], input.copy.unit, 40, 578, 880, 12, 1],
  ];
  return rows.map(([fieldPath, text, x, y, width, size, maxLines]) => {
    return {
      slot: getStockLabelSlot(
        theme,
        STRATIFIED_SPATIAL_SAMPLE_ITEM,
        fieldPath,
        text,
        x,
        y,
        width,
        size,
        maxLines,
      ),
    };
  });
}

function _getCountEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StratifiedBaseSlotEntry[] {
  const selected = input.selectedSiteIds.length;
  const eligible = input.sites.length;
  const specs = [
    ["counts.selected", ["selectedSiteIds"] as const, selected],
    ["counts.eligible", ["sites"] as const, eligible],
    ["counts.unsampled", ["sites"] as const, eligible - selected],
  ] as const;
  return specs.map(([slotId, fieldPath, quantity], index) => {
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
      envelopeTexts: Array.from({ length: quantity + 1 }, (_unused, value) => {
        return String(value);
      }),
    };
    return { slot, isQuestionRole: true, usesEntranceCount: quantity > 0 };
  });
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
    ..._getCopyEntries(input, theme),
    ..._getCountEntries(input, theme),
  ];
}
