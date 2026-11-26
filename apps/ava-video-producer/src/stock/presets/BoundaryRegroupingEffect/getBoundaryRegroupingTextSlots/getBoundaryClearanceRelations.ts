import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BoundaryRegroupingEffect.schema";

function _getZoneRelations(
  input: Readonly<Input>,
  groupingIndex: 0 | 1,
): StockTextNeighbors[] {
  const zones = input.groupings[groupingIndex].zones;
  const isNormalized = input.measure === "normalized";
  return zones.flatMap((_zone, zoneIndex) => {
    const prefix = `groupings.${groupingIndex}.zones.${zoneIndex}`;
    const prevPrefix =
      zoneIndex > 0
        ? `groupings.${groupingIndex}.zones.${zoneIndex - 1}`
        : undefined;
    const nextPrefix =
      zoneIndex + 1 < zones.length
        ? `groupings.${groupingIndex}.zones.${zoneIndex + 1}`
        : undefined;
    return [
      {
        slotId: `${prefix}.summaryKey`,
        above: prevPrefix ? [`${prevPrefix}.summaryKey`] : undefined,
        below: nextPrefix
          ? [`${nextPrefix}.summaryKey`]
          : ["totals.records", "copy.records"],
        right: [`${prefix}.label`],
      },
      {
        slotId: `${prefix}.label`,
        left: [`${prefix}.summaryKey`],
        above: prevPrefix
          ? [`${prevPrefix}.value`]
          : isNormalized
            ? ["copy.per", "rateBase"]
            : ["copy.context"],
        below: [`${prefix}.fraction`],
      },
      {
        slotId: `${prefix}.fraction`,
        above: [`${prefix}.label`],
        below: [`${prefix}.value`],
      },
      {
        slotId: `${prefix}.value`,
        above: [`${prefix}.fraction`],
        below: nextPrefix
          ? [`${nextPrefix}.label`]
          : ["totals.records", "totals.population"],
      },
    ];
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
      right: isNormalized ? ["copy.per"] : undefined,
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
      right: ["copy.population"],
      above: ["totals.records", ...lastKeys],
    },
    {
      slotId: "totals.population",
      left: ["totals.records"],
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
  return [
    {
      slotId: "copy.per",
      above: ["copy.context"],
      left: ["groupings.0.label", "groupings.1.label"],
      right: ["rateBase"],
      below: ["groupings.0.zones.0.label", "groupings.1.zones.0.label"],
    },
    {
      slotId: "rateBase",
      above: ["copy.context"],
      left: ["copy.per"],
      below: ["groupings.0.zones.0.label", "groupings.1.zones.0.label"],
    },
  ];
}

/** Declares symmetric text clearance relations for Boundary Regrouping. */
export function getBoundaryClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const isNormalized = input.measure === "normalized";
  const cellRelations: StockTextNeighbors[] = input.showCellValues
    ? input.cells.flatMap((_cell, index) => {
        return [
          {
            slotId: `cells.${index}.label`,
            below: [`cells.${index}.values`],
          },
          {
            slotId: `cells.${index}.values`,
            above: [`cells.${index}.label`],
          },
        ];
      })
    : [];
  return [
    {
      slotId: "copy.context",
      below: [
        "groupings.0.label",
        "groupings.1.label",
        ...(isNormalized
          ? ["copy.per", "rateBase"]
          : ["groupings.0.zones.0.label", "groupings.1.zones.0.label"]),
      ],
    },
    ...cellRelations,
    ..._getGroupingHeadingRelations(input),
    ..._getZoneRelations(input, 0),
    ..._getZoneRelations(input, 1),
    ..._getTotalsRelations(input),
    ...(isNormalized ? _getNormalizedRelations() : []),
  ];
}
