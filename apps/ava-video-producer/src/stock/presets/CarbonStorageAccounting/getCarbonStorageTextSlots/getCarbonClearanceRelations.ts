import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../CarbonStorageAccounting.schema";

function _getEmissionRowRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const count = input.operatingEmissions.length;
  return input.operatingEmissions.flatMap((_row, index) => {
    const prev = index > 0 ? index - 1 : undefined;
    const next = index + 1 < count ? index + 1 : undefined;
    const nextBelow =
      next !== undefined
        ? [`operatingEmissions.${next}.label`]
        : input.showNetAccounting
          ? ["copy.net"]
          : undefined;
    const nextUnitBelow =
      next !== undefined
        ? [`operatingEmissions.${next}.tonnesCO2e`]
        : input.showNetAccounting
          ? ["copy.net"]
          : undefined;
    return [
      {
        slotId: `operatingEmissions.${index}.label`,
        above:
          prev !== undefined
            ? [`operatingEmissions.${prev}.label`]
            : ["copy.operations"],
        below: nextBelow,
        right: [
          `operatingEmissions.${index}.tonnesCO2e`,
          `operatingEmissions.${index}.unit`,
        ],
      },
      {
        slotId: `operatingEmissions.${index}.tonnesCO2e`,
        above:
          prev !== undefined
            ? [`operatingEmissions.${prev}.unit`]
            : ["copy.operations"],
        below: [`operatingEmissions.${index}.unit`],
        left: [`operatingEmissions.${index}.label`],
      },
      {
        slotId: `operatingEmissions.${index}.unit`,
        above: [`operatingEmissions.${index}.tonnesCO2e`],
        below: nextUnitBelow,
        left: [`operatingEmissions.${index}.label`],
      },
    ];
  });
}

function _getNetRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showNetAccounting) {
    return [];
  }
  const lastIndex = input.operatingEmissions.length - 1;
  return [
    {
      slotId: "copy.net",
      above: [
        `operatingEmissions.${lastIndex}.label`,
        `operatingEmissions.${lastIndex}.unit`,
      ],
      below: ["net.retained", "net.emissions", "net.result"],
    },
    {
      slotId: "net.retained",
      above: ["copy.net"],
      right: ["net.subtractionMark"],
      below: ["copy.accountingUnit"],
    },
    {
      slotId: "net.subtractionMark",
      left: ["net.retained"],
      right: ["net.emissions"],
      below: ["copy.accountingUnit"],
    },
    {
      slotId: "net.emissions",
      above: ["copy.net"],
      left: ["net.subtractionMark"],
      right: ["net.equalsMark"],
      below: ["copy.accountingUnit"],
    },
    {
      slotId: "net.equalsMark",
      left: ["net.emissions"],
      right: ["net.result"],
      below: ["copy.accountingUnit"],
    },
    {
      slotId: "net.result",
      above: ["copy.net"],
      left: ["net.equalsMark"],
      below: ["copy.accountingUnit"],
    },
    {
      slotId: "copy.accountingUnit",
      above: [
        "net.retained",
        "net.subtractionMark",
        "net.emissions",
        "net.equalsMark",
        "net.result",
      ],
      below: ["copy.disclaimer"],
    },
  ];
}

function _getPhysicalRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "copy.air",
      above: ["decision.actionLabel"],
      right: ["copy.capture"],
    },
    {
      slotId: "copy.capture",
      above: ["decision.actionLabel"],
      left: ["copy.air"],
      right: ["copy.released"],
    },
    {
      slotId: "copy.released",
      above: ["decision.actionLabel"],
      left: ["copy.capture"],
      below: ["capture.releasedTonnesCO2"],
    },
    {
      slotId: "capture.releasedTonnesCO2",
      above: ["copy.released"],
      below: ["copy.releasedMassUnit"],
    },
    {
      slotId: "copy.releasedMassUnit",
      above: ["capture.releasedTonnesCO2"],
    },
    {
      slotId: "capture.capturedTonnesCO2",
      below: ["copy.capturedMassUnit"],
    },
    {
      slotId: "copy.capturedMassUnit",
      above: ["capture.capturedTonnesCO2"],
      below: ["copy.retained"],
    },
    {
      slotId: "copy.retained",
      above: ["copy.capturedMassUnit"],
      below: ["capture.retainedTonnesCO2"],
    },
    {
      slotId: "capture.retainedTonnesCO2",
      above: ["copy.retained"],
      below: ["copy.retainedMassUnit"],
    },
    {
      slotId: "copy.retainedMassUnit",
      above: ["capture.retainedTonnesCO2"],
      below: ["copy.disclaimer"],
    },
  ];
}

/** Declares symmetric text clearance relations for Carbon Storage. */
export function getCarbonClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    { slotId: "boundary.label", below: ["boundary.periodLabel"] },
    {
      slotId: "boundary.periodLabel",
      above: ["boundary.label"],
      below: ["boundary.includedActivities"],
    },
    {
      slotId: "boundary.includedActivities",
      above: ["boundary.periodLabel"],
      below: ["decision.actorLabel", "copy.operations"],
    },
    {
      slotId: "decision.actorLabel",
      above: ["boundary.includedActivities"],
      below: ["decision.actionLabel"],
      right: ["copy.operations"],
    },
    {
      slotId: "decision.actionLabel",
      above: ["decision.actorLabel"],
      below: ["copy.air", "copy.capture", "copy.released"],
      right: ["copy.operations"],
    },
    {
      slotId: "copy.operations",
      above: ["boundary.includedActivities"],
      left: ["decision.actorLabel", "decision.actionLabel"],
      below: ["operatingEmissions.0.label", "operatingEmissions.0.tonnesCO2e"],
    },
    ..._getPhysicalRelations(),
    ..._getEmissionRowRelations(input),
    ..._getNetRelations(input),
    {
      slotId: "copy.disclaimer",
      above: [
        "copy.retainedMassUnit",
        ...(input.showNetAccounting ? ["copy.accountingUnit"] : []),
      ],
    },
  ];
}
