import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BoundaryRegroupingEffect.schema";

function _createZoneTopAbove(
  previousNeighbor: string | undefined,
  isNormalized: boolean,
): string[] {
  if (previousNeighbor) {
    return [`${previousNeighbor}.value`];
  }
  return isNormalized
    ? ["copy.per", "rateBase", "copy.context"]
    : ["copy.context"];
}

function _createZoneSummaryRelation(
  prefix: string,
  previousNeighbor: string,
  nextNeighbor: string,
): StockTextNeighbors {
  return {
    slotId: `${prefix}.summaryKey`,
    above: previousNeighbor
      ? [`${previousNeighbor}.summaryKey`]
      : ["copy.context"],
    below: nextNeighbor
      ? [`${nextNeighbor}.summaryKey`]
      : ["totals.records", "copy.records"],
    right: [`${prefix}.label`, `${prefix}.fraction`],
  };
}

function _createOneZoneRelations(
  groupingIndex: 0 | 1,
  zoneIndex: number,
  zoneCount: number,
  isNormalized: boolean,
): StockTextNeighbors[] {
  const prefix = `groupings.${groupingIndex}.zones.${zoneIndex}`;
  const previousNeighbor =
    zoneIndex > 0 ? `groupings.${groupingIndex}.zones.${zoneIndex - 1}` : "";
  const nextNeighbor =
    zoneIndex + 1 < zoneCount
      ? `groupings.${groupingIndex}.zones.${zoneIndex + 1}`
      : "";
  const topAbove = _createZoneTopAbove(
    previousNeighbor || undefined,
    isNormalized,
  );
  return [
    _createZoneSummaryRelation(prefix, previousNeighbor, nextNeighbor),
    {
      slotId: `${prefix}.label`,
      left: [`${prefix}.summaryKey`],
      above: topAbove,
      below: [`${prefix}.fraction`],
    },
    {
      slotId: `${prefix}.fraction`,
      left: [`${prefix}.summaryKey`],
      above: [`${prefix}.label`, ...topAbove],
      below: [`${prefix}.value`],
    },
    {
      slotId: `${prefix}.value`,
      above: [`${prefix}.fraction`],
      below: nextNeighbor
        ? [`${nextNeighbor}.label`, `${nextNeighbor}.fraction`]
        : ["totals.records", "totals.population"],
    },
  ];
}

function _getZoneRelations(
  input: Readonly<Input>,
  groupingIndex: 0 | 1,
): StockTextNeighbors[] {
  const zones = input.groupings[groupingIndex].zones;
  const isNormalized = input.measure === "normalized";
  return zones.flatMap((_zone, zoneIndex) => {
    return _createOneZoneRelations(
      groupingIndex,
      zoneIndex,
      zones.length,
      isNormalized,
    );
  });
}

function _getGroupingHeadingRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const isNormalized = input.measure === "normalized";
  return ([0, 1] as const).map((groupingIndex) => {
    return {
      slotId: `groupings.${groupingIndex}.label`,
      above: ["copy.context"],
      right: isNormalized ? ["copy.per", "rateBase"] : undefined,
    };
  });
}

function _getTotalsRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const lastValues = ([0, 1] as const).map((groupingIndex) => {
    const lastIndex = input.groupings[groupingIndex].zones.length - 1;
    return `groupings.${groupingIndex}.zones.${lastIndex}.value`;
  });
  const lastKeys = ([0, 1] as const).map((groupingIndex) => {
    const lastIndex = input.groupings[groupingIndex].zones.length - 1;
    return `groupings.${groupingIndex}.zones.${lastIndex}.summaryKey`;
  });
  return [
    {
      slotId: "copy.total",
      right: ["totals.records", "copy.records"],
    },
    {
      slotId: "totals.records",
      left: ["copy.total"],
      right: ["totals.population"],
      above: [...lastValues, ...lastKeys],
      below: ["copy.records"],
    },
    {
      slotId: "copy.records",
      left: ["copy.total"],
      right: ["copy.population", "totals.population"],
      above: ["totals.records", ...lastKeys],
    },
    {
      slotId: "totals.population",
      left: ["totals.records", "copy.records"],
      above: lastValues,
      below: ["copy.population"],
    },
    {
      slotId: "copy.population",
      left: ["copy.records"],
      above: ["totals.population"],
    },
  ];
}

function _getNormalizedRelations(): StockTextNeighbors[] {
  const firstZoneTop = [
    "groupings.0.zones.0.label",
    "groupings.1.zones.0.label",
    "groupings.0.zones.0.fraction",
    "groupings.1.zones.0.fraction",
  ];
  return [
    {
      slotId: "copy.per",
      above: ["copy.context"],
      left: ["groupings.0.label", "groupings.1.label"],
      right: ["rateBase"],
      below: firstZoneTop,
    },
    {
      slotId: "rateBase",
      above: ["copy.context"],
      left: ["copy.per", "groupings.0.label", "groupings.1.label"],
      below: firstZoneTop,
    },
  ];
}

function _getCellRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showCellValues) {
    return [];
  }
  return input.cells.flatMap((_cell, index) => {
    return [
      { slotId: `cells.${index}.label`, below: [`cells.${index}.values`] },
      { slotId: `cells.${index}.values`, above: [`cells.${index}.label`] },
    ];
  });
}

/** Declares symmetric text clearance relations for Boundary Regrouping. */
export function getBoundaryClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const isNormalized = input.measure === "normalized";
  return [
    {
      slotId: "copy.context",
      below: [
        "groupings.0.label",
        "groupings.1.label",
        "groupings.0.zones.0.summaryKey",
        "groupings.1.zones.0.summaryKey",
        "groupings.0.zones.0.label",
        "groupings.1.zones.0.label",
        "groupings.0.zones.0.fraction",
        "groupings.1.zones.0.fraction",
        ...(isNormalized ? ["copy.per", "rateBase"] : []),
      ],
    },
    ..._getCellRelations(input),
    ..._getGroupingHeadingRelations(input),
    ..._getZoneRelations(input, 0),
    ..._getZoneRelations(input, 1),
    ..._getTotalsRelations(input),
    ...(isNormalized ? _getNormalizedRelations() : []),
  ];
}
