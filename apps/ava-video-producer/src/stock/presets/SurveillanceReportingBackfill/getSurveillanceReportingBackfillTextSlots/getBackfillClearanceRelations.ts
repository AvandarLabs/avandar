import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SurveillanceReportingBackfill.schema";

function _getTopHeaderRelations(recordCount: number): StockTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.earlier", "copy.revised"] },
    {
      slotId: "copy.earlier",
      above: ["copy.context"],
      right: ["copy.revised"],
      below: ["snapshots.0.label"],
    },
    {
      slotId: "copy.revised",
      above: ["copy.context"],
      left: ["copy.earlier"],
      below: ["snapshots.1.label"],
    },
    {
      slotId: "snapshots.0.label",
      above: ["copy.earlier"],
      right: ["snapshots.1.label"],
      below: ["totals.earlier"],
    },
    {
      slotId: "snapshots.1.label",
      above: ["copy.revised"],
      left: ["snapshots.0.label"],
      below: [
        "totals.revised",
        ...(recordCount > 0 ? ["records.0.key", "records.0.label"] : []),
      ],
    },
  ];
}

function _getTotalsAndFooterRelations(
  recordCount: number,
  binCount: number,
): StockTextNeighbors[] {
  const binIds = Array.from({ length: binCount }, (_unused, index) => {
    return `eventBins.${index}.label`;
  });
  return [
    {
      slotId: "totals.earlier",
      above: ["snapshots.0.label"],
      right: ["totals.revised"],
      below: ["copy.newReports"],
    },
    {
      slotId: "totals.revised",
      above: ["snapshots.1.label"],
      left: ["totals.earlier"],
      right: recordCount > 0 ? ["records.0.key"] : undefined,
      below: ["copy.newReports"],
    },
    {
      slotId: "copy.newReports",
      above: ["totals.earlier", "totals.revised"],
      right: [
        ...(recordCount > 1 ? ["records.1.key"] : []),
        ...(recordCount > 2 ? ["records.2.key"] : []),
      ],
    },
    { slotId: "copy.axis", above: binIds, right: ["copy.unit"] },
    {
      slotId: "copy.unit",
      above: recordCount > 0 ? [`records.${recordCount - 1}.label`] : undefined,
      left: ["copy.axis"],
    },
  ];
}

function _getRecordRowRelations(recordCount: number): StockTextNeighbors[] {
  return Array.from({ length: recordCount }, (_unused, index) => {
    const keyLeft =
      index === 0
        ? ["totals.revised"]
        : index === 1 || index === 2
          ? ["copy.newReports"]
          : undefined;
    return [
      {
        slotId: `records.${index}.key`,
        above:
          index === 0 ? ["snapshots.1.label"] : [`records.${index - 1}.key`],
        below:
          index + 1 < recordCount ? [`records.${index + 1}.key`] : undefined,
        left: keyLeft,
        right: [`records.${index}.label`],
      },
      {
        slotId: `records.${index}.label`,
        above:
          index === 0 ? ["snapshots.1.label"] : [`records.${index - 1}.label`],
        below:
          index + 1 < recordCount
            ? [`records.${index + 1}.label`]
            : ["copy.unit"],
        left: [`records.${index}.key`],
      },
    ];
  }).flat();
}

function _getBinRelations(binCount: number): StockTextNeighbors[] {
  return Array.from({ length: binCount }, (_unused, index) => {
    return {
      slotId: `eventBins.${index}.label`,
      left: index > 0 ? [`eventBins.${index - 1}.label`] : undefined,
      right:
        index + 1 < binCount ? [`eventBins.${index + 1}.label`] : undefined,
      below: ["copy.axis"],
    };
  });
}

/**
 * Returns symmetric text-to-text clearance relations for all static
 * `surveillance-reporting-backfill` labels.
 */
export function getBackfillClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ..._getTopHeaderRelations(input.records.length),
    ..._getTotalsAndFooterRelations(
      input.records.length,
      input.eventBins.length,
    ),
    ..._getRecordRowRelations(input.records.length),
    ..._getBinRelations(input.eventBins.length),
  ];
}
