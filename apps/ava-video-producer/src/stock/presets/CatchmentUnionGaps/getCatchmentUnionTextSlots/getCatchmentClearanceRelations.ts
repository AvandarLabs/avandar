import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../CatchmentUnionGaps.schema";

function _getCatchmentLabelRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const count = input.catchments.length;
  return input.catchments.map((_catchment, index) => {
    return {
      slotId: `catchments.${index}.label`,
      above: ["copy.context"],
      left: index > 0 ? [`catchments.${index - 1}.label`] : undefined,
      right: index + 1 < count ? [`catchments.${index + 1}.label`] : undefined,
      below: index >= 2 ? ["households.0.label"] : undefined,
    };
  });
}

function _getHouseholdLabelRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const measureSlotId = `copy.${input.measure}`;
  const count = input.households.length;
  const rightCatchments = input.catchments
    .map((_catchment, index) => {
      return index;
    })
    .filter((index) => {
      return index >= 2;
    })
    .map((index) => {
      return `catchments.${index}.label`;
    });
  return input.households.map((_household, index) => {
    return {
      slotId: `households.${index}.label`,
      above:
        index === 0
          ? rightCatchments.length > 0
            ? rightCatchments
            : undefined
          : [`households.${index - 1}.label`],
      below:
        index + 1 < count ? [`households.${index + 1}.label`] : [measureSlotId],
    };
  });
}

function _getSummaryRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const measureSlotId = `copy.${input.measure}`;
  const lastHousehold = `households.${input.households.length - 1}.label`;
  return [
    {
      slotId: measureSlotId,
      above: [lastHousehold],
      below: ["copy.covered", "copy.uncovered", "copy.total"],
    },
    {
      slotId: "copy.covered",
      above: [measureSlotId],
      right: ["copy.uncovered"],
      below: ["summary.coveredCount"],
    },
    {
      slotId: "copy.uncovered",
      above: [measureSlotId],
      left: ["copy.covered"],
      right: ["copy.total"],
      below: ["summary.uncoveredCount"],
    },
    {
      slotId: "copy.total",
      above: [measureSlotId],
      left: ["copy.uncovered"],
      below: ["summary.denominatorCount"],
    },
    {
      slotId: "summary.coveredCount",
      above: ["copy.covered"],
      right: ["summary.uncoveredCount"],
      below: ["copy.overlap"],
    },
    {
      slotId: "summary.uncoveredCount",
      above: ["copy.uncovered"],
      left: ["summary.coveredCount"],
      right: ["summary.denominatorCount"],
      below: ["copy.overlap"],
    },
    {
      slotId: "summary.denominatorCount",
      above: ["copy.total"],
      left: ["summary.uncoveredCount"],
      below: ["copy.overlap"],
    },
    {
      slotId: "copy.overlap",
      above: [
        "summary.coveredCount",
        "summary.uncoveredCount",
        "summary.denominatorCount",
      ],
    },
  ];
}

/** Declares symmetric text clearance relations for Catchment Union Gaps. */
export function getCatchmentClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    {
      slotId: "copy.context",
      below: input.catchments.map((_catchment, index) => {
        return `catchments.${index}.label`;
      }),
    },
    ..._getCatchmentLabelRelations(input),
    ..._getHouseholdLabelRelations(input),
    ..._getSummaryRelations(input),
  ];
}
