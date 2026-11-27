import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../StratifiedSpatialSample.schema";

type StratifiedSlotGroups = Readonly<{
  stratumColumns: ReadonlyArray<readonly string[]>;
  allStratumHeaderIds: readonly string[];
  calloutIds: readonly string[];
  siteRows: ReadonlyArray<readonly string[]>;
  allSiteIds: readonly string[];
  summaryColumns: ReadonlyArray<readonly string[]>;
  allSummaryIds: readonly string[];
}>;

function _createSlotGroups(input: Readonly<Input>): StratifiedSlotGroups {
  const selectedIds = new Set(input.selectedSiteIds);
  const stratumColumns = input.strata.map((_stratum, index) => {
    return [
      `strata.${index}.key`,
      `strata.${index}.label`,
      `strata.${index}.fraction`,
    ];
  });
  const calloutIds = input.strata.map((_stratum, index) => {
    return `strata.${index}.calloutKey`;
  });
  const siteRows = input.sites.map((site, index) => {
    const showLabel = input.showUnselectedLabels || selectedIds.has(site.id);
    return showLabel
      ? [`sites.${index}.key`, `sites.${index}.label`]
      : [`sites.${index}.key`];
  });
  const summaryColumns: ReadonlyArray<readonly string[]> = [
    ["copy.selected", "counts.selected"],
    ["copy.eligible", "counts.eligible"],
    ["copy.unsampled", "counts.unsampled"],
  ];
  return {
    stratumColumns,
    allStratumHeaderIds: stratumColumns.flat(),
    calloutIds,
    siteRows,
    allSiteIds: siteRows.flat(),
    summaryColumns,
    allSummaryIds: summaryColumns.flat(),
  };
}

function _getStratumHeaderRelations(
  groups: StratifiedSlotGroups,
): StockTextNeighbors[] {
  const belowHeader = [
    ...groups.calloutIds,
    ...groups.allSiteIds,
    ...groups.allSummaryIds,
    "copy.unit",
  ];
  return groups.stratumColumns.flatMap((column, index) => {
    const [keyId, labelId, fractionId] = column;
    const leftColumns = groups.stratumColumns.slice(0, index).flat();
    const rightColumns = groups.stratumColumns.slice(index + 1).flat();
    return [
      {
        slotId: keyId,
        above: ["copy.context"],
        left: leftColumns,
        right: [labelId, ...rightColumns],
        below: [fractionId, ...belowHeader],
      },
      {
        slotId: labelId,
        above: ["copy.context"],
        left: [...leftColumns, keyId],
        right: rightColumns,
        below: [fractionId, ...belowHeader],
      },
      {
        slotId: fractionId,
        above: ["copy.context", keyId, labelId],
        left: leftColumns,
        right: rightColumns,
        below: belowHeader,
      },
    ];
  });
}

function _getMiddleBandRelations(
  groups: StratifiedSlotGroups,
): StockTextNeighbors[] {
  const aboveMiddle = ["copy.context", ...groups.allStratumHeaderIds];
  const belowMiddle = [...groups.allSummaryIds, "copy.unit"];
  const calloutRelations = groups.calloutIds.map((slotId, index) => {
    return {
      slotId,
      above: aboveMiddle,
      left: groups.calloutIds.slice(0, index),
      right: [...groups.calloutIds.slice(index + 1), ...groups.allSiteIds],
      below: belowMiddle,
    };
  });
  const siteRelations = groups.siteRows.flatMap((row, rowIndex) => {
    const aboveRows = groups.siteRows.slice(0, rowIndex).flat();
    const belowRows = groups.siteRows.slice(rowIndex + 1).flat();
    const [keyId, labelId] = row;
    return [
      {
        slotId: keyId,
        above: [...aboveMiddle, ...aboveRows],
        left: groups.calloutIds,
        right: labelId ? [labelId] : [],
        below: [...belowRows, ...belowMiddle],
      },
      ...(labelId
        ? [
            {
              slotId: labelId,
              above: [...aboveMiddle, ...aboveRows],
              left: [...groups.calloutIds, keyId],
              below: [...belowRows, ...belowMiddle],
            },
          ]
        : []),
    ];
  });
  return [...calloutRelations, ...siteRelations];
}

function _getSummaryRelations(
  groups: StratifiedSlotGroups,
): StockTextNeighbors[] {
  const aboveSummary = [
    "copy.context",
    ...groups.allStratumHeaderIds,
    ...groups.calloutIds,
    ...groups.allSiteIds,
  ];
  const columnRelations = groups.summaryColumns.flatMap((column, index) => {
    const [labelId, countId] = column;
    const leftColumns = groups.summaryColumns.slice(0, index).flat();
    const rightColumns = groups.summaryColumns.slice(index + 1).flat();
    return [
      {
        slotId: labelId,
        above: aboveSummary,
        left: leftColumns,
        right: rightColumns,
        below: [countId, "copy.unit"],
      },
      {
        slotId: countId,
        above: [...aboveSummary, labelId],
        left: leftColumns,
        right: rightColumns,
        below: ["copy.unit"],
      },
    ];
  });
  return [
    ...columnRelations,
    {
      slotId: "copy.unit",
      above: [...aboveSummary, ...groups.allSummaryIds],
    },
  ];
}

/**
 * Builds symmetric transitive text-to-text clearance relations across every
 * coexisting `stratified-spatial-sample` context, stratum, callout, site,
 * summary, count, and unit slot.
 */
export function getStratifiedClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const groups = _createSlotGroups(input);
  return [
    {
      slotId: "copy.context",
      below: [
        ...groups.allStratumHeaderIds,
        ...groups.calloutIds,
        ...groups.allSiteIds,
        ...groups.allSummaryIds,
        "copy.unit",
      ],
    },
    ..._getStratumHeaderRelations(groups),
    ..._getMiddleBandRelations(groups),
    ..._getSummaryRelations(groups),
  ];
}
