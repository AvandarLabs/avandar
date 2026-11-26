import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../CarbonStorageAccounting.schema";

const BANNER_ABOVE = [
  "boundary.includedActivities",
  "boundary.periodLabel",
  "boundary.label",
] as const;

const NET_ROW_IDS = [
  "net.retained",
  "net.subtractionMark",
  "net.emissions",
  "net.equalsMark",
  "net.result",
] as const;

const LEFT_PHYSICAL_RIGHT_EDGE = [
  "copy.released",
  "capture.releasedTonnesCO2",
  "copy.releasedMassUnit",
] as const;

const TOP_PHYSICAL_IDS = [
  "copy.air",
  "copy.capture",
  "copy.released",
  "capture.releasedTonnesCO2",
  "copy.releasedMassUnit",
] as const;

const LOWER_PHYSICAL_CHAIN = [
  "capture.capturedTonnesCO2",
  "copy.capturedMassUnit",
  "copy.retained",
  "capture.retainedTonnesCO2",
  "copy.retainedMassUnit",
] as const;

function _getRowIndices(count: number): number[] {
  return Array.from({ length: count }, (_unused, index) => {
    return index;
  });
}

function _getEmissionFieldIds(
  indices: readonly number[],
  fields: readonly string[],
): string[] {
  return indices.flatMap((index) => {
    return fields.map((field) => {
      return `operatingEmissions.${index}.${field}`;
    });
  });
}

function _createOneEmissionRowRelations(
  input: Readonly<Input>,
  index: number,
  allIndices: readonly number[],
): StockTextNeighbors[] {
  const above = allIndices.filter((other) => {
    return other < index;
  });
  const below = allIndices.filter((other) => {
    return other > index;
  });
  const netBelow = input.showNetAccounting
    ? ["copy.net", ...NET_ROW_IDS, "copy.accountingUnit", "copy.disclaimer"]
    : ["copy.disclaimer"];
  const headerAbove = [...BANNER_ABOVE, "copy.operations"];
  const valueAbove = [
    ...headerAbove,
    ..._getEmissionFieldIds(above, ["tonnesCO2e", "unit"]),
  ];
  const valueBelow = [
    ..._getEmissionFieldIds(below, ["tonnesCO2e", "unit"]),
    ...netBelow,
  ];
  return [
    {
      slotId: `operatingEmissions.${index}.label`,
      above: [...headerAbove, ..._getEmissionFieldIds(above, ["label"])],
      below: [..._getEmissionFieldIds(below, ["label"]), ...netBelow],
      left: LEFT_PHYSICAL_RIGHT_EDGE,
      right: _getEmissionFieldIds([index], ["tonnesCO2e", "unit"]),
    },
    {
      slotId: `operatingEmissions.${index}.tonnesCO2e`,
      above: valueAbove,
      below: [`operatingEmissions.${index}.unit`, ...valueBelow],
      left: [`operatingEmissions.${index}.label`],
    },
    {
      slotId: `operatingEmissions.${index}.unit`,
      above: [...valueAbove, `operatingEmissions.${index}.tonnesCO2e`],
      below: valueBelow,
      left: [`operatingEmissions.${index}.label`],
    },
  ];
}

function _createNetRowEntryRelations(
  aboveEmissionIds: readonly string[],
): StockTextNeighbors[] {
  const above = ["copy.net", ...aboveEmissionIds];
  const below = ["copy.accountingUnit", "copy.disclaimer"];
  return NET_ROW_IDS.map((slotId, index) => {
    return {
      slotId,
      above,
      left: index > 0 ? [NET_ROW_IDS[index - 1]] : undefined,
      right:
        index + 1 < NET_ROW_IDS.length ? [NET_ROW_IDS[index + 1]] : undefined,
      below,
    };
  });
}

function _getNetRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showNetAccounting) {
    return [];
  }
  const indices = _getRowIndices(input.operatingEmissions.length);
  const aboveEmissionIds = [
    "copy.operations",
    ..._getEmissionFieldIds(indices, ["label", "tonnesCO2e", "unit"]),
  ];
  return [
    {
      slotId: "copy.net",
      above: aboveEmissionIds,
      below: [...NET_ROW_IDS, "copy.accountingUnit", "copy.disclaimer"],
    },
    ..._createNetRowEntryRelations(aboveEmissionIds),
    {
      slotId: "copy.accountingUnit",
      above: [...NET_ROW_IDS, "copy.net", ...aboveEmissionIds],
      below: ["copy.disclaimer"],
    },
  ];
}

function _getTopPhysicalRelations(
  emissionLabels: readonly string[],
): StockTextNeighbors[] {
  const topAbove = [
    "decision.actionLabel",
    "decision.actorLabel",
    ...BANNER_ABOVE,
  ];
  return [
    {
      slotId: "copy.air",
      above: topAbove,
      right: ["copy.capture", "copy.released"],
    },
    {
      slotId: "copy.capture",
      above: topAbove,
      left: ["copy.air"],
      right: ["copy.released"],
    },
    {
      slotId: "copy.released",
      above: topAbove,
      left: ["copy.capture", "copy.air"],
      right: emissionLabels,
      below: ["capture.releasedTonnesCO2", "copy.releasedMassUnit"],
    },
    {
      slotId: "capture.releasedTonnesCO2",
      above: ["copy.released", ...topAbove],
      right: emissionLabels,
      below: ["copy.releasedMassUnit"],
    },
    {
      slotId: "copy.releasedMassUnit",
      above: ["capture.releasedTonnesCO2", "copy.released", ...topAbove],
      right: emissionLabels,
    },
  ];
}

function _getLowerPhysicalRelations(): StockTextNeighbors[] {
  return LOWER_PHYSICAL_CHAIN.map((slotId, index) => {
    const above = LOWER_PHYSICAL_CHAIN.slice(0, index);
    return {
      slotId,
      above: above.length > 0 ? above : undefined,
      below: [...LOWER_PHYSICAL_CHAIN.slice(index + 1), "copy.disclaimer"],
    };
  });
}

function _getBoundaryBannerRelations(
  emissionTargets: readonly string[],
): StockTextNeighbors[] {
  const bannerBelow = [
    "decision.actorLabel",
    "decision.actionLabel",
    "copy.operations",
    ...TOP_PHYSICAL_IDS,
    ...emissionTargets,
  ];
  return [
    {
      slotId: "boundary.label",
      below: [
        "boundary.periodLabel",
        "boundary.includedActivities",
        ...bannerBelow,
      ],
    },
    {
      slotId: "boundary.periodLabel",
      above: ["boundary.label"],
      below: ["boundary.includedActivities", ...bannerBelow],
    },
    {
      slotId: "boundary.includedActivities",
      above: ["boundary.periodLabel", "boundary.label"],
      below: bannerBelow,
    },
  ];
}

function _getDecisionAndOperationsRelations(
  input: Readonly<Input>,
  emissionTargets: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "decision.actorLabel",
      above: [...BANNER_ABOVE],
      below: ["decision.actionLabel", ...TOP_PHYSICAL_IDS],
      right: ["copy.operations"],
    },
    {
      slotId: "decision.actionLabel",
      above: ["decision.actorLabel", ...BANNER_ABOVE],
      below: TOP_PHYSICAL_IDS,
      right: ["copy.operations"],
    },
    {
      slotId: "copy.operations",
      above: [...BANNER_ABOVE],
      left: ["decision.actorLabel", "decision.actionLabel"],
      below: [
        ...emissionTargets,
        ...(input.showNetAccounting
          ? ["copy.net", ...NET_ROW_IDS, "copy.accountingUnit"]
          : []),
      ],
    },
  ];
}

/** Declares symmetric text clearance relations for Carbon Storage. */
export function getCarbonClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const indices = _getRowIndices(input.operatingEmissions.length);
  const emissionLabels = _getEmissionFieldIds(indices, ["label"]);
  const emissionAll = _getEmissionFieldIds(indices, [
    "label",
    "tonnesCO2e",
    "unit",
  ]);
  return [
    ..._getBoundaryBannerRelations(emissionAll),
    ..._getDecisionAndOperationsRelations(input, emissionAll),
    ..._getTopPhysicalRelations(emissionLabels),
    ..._getLowerPhysicalRelations(),
    ...indices.flatMap((index) => {
      return _createOneEmissionRowRelations(input, index, indices);
    }),
    ..._getNetRelations(input),
    {
      slotId: "copy.disclaimer",
      above: [
        ...LOWER_PHYSICAL_CHAIN,
        ...emissionAll,
        ...(input.showNetAccounting
          ? ["copy.accountingUnit", ...NET_ROW_IDS, "copy.net"]
          : []),
      ],
    },
  ];
}
